import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
assert(existsSync(join(root, "public/build/manifest.json")), "Run npm run build before the browser test.");

const run = mkdtempSync(join(tmpdir(), "ravu-home-member-network-"));
for (const path of [
    "storage/framework/sessions",
    "storage/framework/views",
    "storage/framework/cache/data",
    "storage/logs",
    "uploads",
]) {
    mkdirSync(join(run, path), { recursive: true });
}
writeFileSync(join(run, "database.sqlite"), "");

const env = {
    ...process.env,
    RAVU_BROWSER_TEST_DIR: run,
    APP_ENV: "local",
    APP_DEBUG: "true",
    APP_KEY: `base64:${randomBytes(32).toString("base64")}`,
    APP_CONFIG_CACHE: join(run, "config.php"),
    DB_CONNECTION: "sqlite",
    DB_DATABASE: join(run, "database.sqlite"),
    DB_URL: "",
    CACHE_STORE: "array",
    SESSION_DRIVER: "file",
    SESSION_DOMAIN: "",
    SESSION_SECURE_COOKIE: "false",
    SESSION_COOKIE: "ravu_home_network_browser_test",
    MAIL_MAILER: "array",
    QUEUE_CONNECTION: "sync",
    RAVU_APP_SHARED_ACCOUNTS: "false",
    MEMBERSHIP_REVENUE_SOURCE: "demo",
    MEMBERSHIP_MEMBER_SOURCE: "demo",
    PARTNER_LICENCE_VERIFICATION: "false",
    PARTNER_DOCUMENTS_DISK: "local",
    PARTNER_IDLE_TIMEOUT: "0",
    LOG_CHANNEL: "single",
};

const seed = spawnSync("php", ["tests/Browser/fixtures.php"], {
    cwd: root,
    env,
    encoding: "utf8",
});
assert.equal(seed.status, 0, seed.stdout + seed.stderr);

const port = await new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.on("error", reject);
    probe.listen(0, "127.0.0.1", () => {
        const { port: availablePort } = probe.address();
        probe.close(() => resolvePort(availablePort));
    });
});
const origin = `http://127.0.0.1:${port}`;
env.APP_URL = origin;

const log = createWriteStream(join(run, "server.log"));
const server = spawn(
    "php",
    ["-S", `127.0.0.1:${port}`, "-t", "public", "tests/Browser/server.php"],
    { cwd: root, env },
);
server.stdout.pipe(log);
server.stderr.pipe(log);

let browser;
try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
        if (server.exitCode !== null) throw new Error(`PHP server exited; see ${run}/server.log`);
        try {
            ready = (await fetch(origin)).ok;
        } catch {}
        if (ready) break;
        await delay(100);
    }
    assert(ready, "PHP server did not become ready.");

    const executablePath = process.env.BROWSER_EXECUTABLE || chromium.executablePath();
    assert(existsSync(executablePath), "Set BROWSER_EXECUTABLE to an installed Chromium browser.");
    browser = await chromium.launch({ executablePath, headless: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.setDefaultTimeout(5000);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));

    const response = await page.goto(origin, { waitUntil: "domcontentloaded" });
    assert.equal(response?.status(), 200);
    const networkHeading = page.getByRole("heading", {
        name: "Members in the centre. Help all around.",
    });
    await networkHeading.waitFor({ state: "visible" });

    const headings = await page.locator("h2").allTextContents();
    const appIndex = headings.findIndex((heading) => heading.includes("Rides and membership"));
    const networkIndex = headings.findIndex((heading) => heading.includes("Members in the centre"));
    assert(
        appIndex > networkIndex && networkIndex >= 0,
        "Member network should appear before the app showcase.",
    );

    const ecosystemSection = page.locator("#ecosystem");
    assert.equal(
        await ecosystemSection.evaluate((element) => getComputedStyle(element).backgroundColor),
        "rgb(255, 255, 255)",
        "The ecosystem section should have a white background.",
    );
    assert.equal(
        await ecosystemSection.locator("#ecosystem-title").evaluate(
            (element) => getComputedStyle(element).textAlign,
        ),
        "center",
        "The ecosystem title should be centered.",
    );
    assert.equal(
        await ecosystemSection.locator("p").first().evaluate(
            (element) => getComputedStyle(element).textAlign,
        ),
        "center",
        "The ecosystem description should be centered.",
    );
    const ecosystemTrack = page.locator('[data-ecosystem-track="desktop"]');
    const ecosystemTrackHandle = await ecosystemTrack.elementHandle();
    assert(
        await ecosystemTrack.evaluate(
            (element) =>
                new DOMMatrixReadOnly(getComputedStyle(element).transform).a < 0.01,
        ),
        "The ecosystem connector should begin unfilled.",
    );
    await ecosystemSection.scrollIntoViewIfNeeded();
    await page.waitForFunction((element) => {
        const scale = new DOMMatrixReadOnly(getComputedStyle(element).transform).a;
        return scale > 0.05 && scale < 0.95;
    }, ecosystemTrackHandle);
    await page.waitForFunction((element) => {
        const scale = new DOMMatrixReadOnly(getComputedStyle(element).transform).a;
        return scale >= 0.99;
    }, ecosystemTrackHandle);

    const saveButton = page.getByRole("button", { name: "Save" });
    await saveButton.click();
    assert.equal(await saveButton.getAttribute("aria-pressed"), "true");
    await page.getByText("Confirmed RAVU partner businesses").waitFor();

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    const reducedMotionTrack = page.locator('[data-ecosystem-track="desktop"]');
    await reducedMotionTrack.waitFor({ state: "attached" });
    assert(
        await reducedMotionTrack.evaluate(
            (element) =>
                new DOMMatrixReadOnly(getComputedStyle(element).transform).a >= 0.99,
        ),
        "Reduced motion should show the completed, static ecosystem connector.",
    );

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    await page.getByRole("heading", {
        name: "Members in the centre. Help all around.",
    }).waitFor({ state: "visible" });
    assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
        "Homepage should not overflow horizontally at 390px.",
    );

    const howItWorksResponse = await page.goto(`${origin}/how-it-works`, {
        waitUntil: "domcontentloaded",
    });
    assert.equal(howItWorksResponse?.status(), 200);
    await page.getByRole("heading", {
        name: "Members in the centre. Help all around.",
    }).waitFor();
    const howItWorksHeadings = await page.locator("h2").allTextContents();
    const howItWorksNetworkIndex = howItWorksHeadings.findIndex((heading) =>
        heading.includes("Members in the centre"),
    );
    const audienceIndex = howItWorksHeadings.findIndex((heading) =>
        heading.includes("Who is RAVU for?"),
    );
    assert(
        howItWorksNetworkIndex >= 0 && audienceIndex > howItWorksNetworkIndex,
        "The How It Works page should keep the audience section after the member network.",
    );

    assert.deepEqual(errors, [], "Browser errors");
    console.log("PASS: the ecosystem connector animates and respects reduced motion; member-network checks and 390px overflow also pass.");
} catch (error) {
    console.error(`Browser failure artifacts: ${run}`);
    throw error;
} finally {
    await browser?.close();
    server.kill();
    log.end();
}
