import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createWriteStream, existsSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
assert(existsSync(join(root, 'public/build/manifest.json')), 'Run npm run build before the browser test.');
const run = mkdtempSync(join(tmpdir(), 'ravu-registration-browser-'));
for (const path of ['storage/framework/sessions', 'storage/framework/views', 'storage/framework/cache/data', 'storage/logs', 'uploads']) {
    mkdirSync(join(run, path), { recursive: true });
}
writeFileSync(join(run, 'database.sqlite'), '');
const env = {
    ...process.env, RAVU_BROWSER_TEST_DIR: run, APP_ENV: 'local', APP_DEBUG: 'true',
    APP_KEY: `base64:${randomBytes(32).toString('base64')}`, APP_CONFIG_CACHE: join(run, 'config.php'),
    DB_CONNECTION: 'sqlite', DB_DATABASE: join(run, 'database.sqlite'), DB_URL: '',
    CACHE_STORE: 'array', SESSION_DRIVER: 'file', SESSION_DOMAIN: '', SESSION_SECURE_COOKIE: 'false',
    SESSION_COOKIE: 'ravu_browser_test', MAIL_MAILER: 'array', QUEUE_CONNECTION: 'sync',
    RAVU_APP_SHARED_ACCOUNTS: 'false', MEMBERSHIP_REVENUE_SOURCE: 'demo', MEMBERSHIP_MEMBER_SOURCE: 'demo',
    PARTNER_LICENCE_VERIFICATION: 'false', PARTNER_DOCUMENTS_DISK: 'local', PARTNER_IDLE_TIMEOUT: '0',
    LOG_CHANNEL: 'single',
};
const seed = spawnSync('php', ['tests/Browser/fixtures.php'], { cwd: root, env, encoding: 'utf8' });
assert.equal(seed.status, 0, seed.stdout + seed.stderr);
const port = await new Promise((resolvePort, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
        const { port } = probe.address();
        probe.close(() => resolvePort(port));
    });
});
const origin = `http://127.0.0.1:${port}`;
env.APP_URL = origin;
const log = createWriteStream(join(run, 'server.log'));
const server = spawn('php', ['-S', `127.0.0.1:${port}`, '-t', 'public', 'tests/Browser/server.php'], { cwd: root, env });
server.stdout.pipe(log);
server.stderr.pipe(log);
let browser;
let page;
try {
    let ready = false;
    for (let attempt = 0; attempt < 50; attempt++) {
        if (server.exitCode !== null) throw new Error(`PHP server exited; see ${run}/server.log`);
        try { ready = (await fetch(`${origin}/login`)).ok; } catch {}
        if (ready) break;
        await delay(100);
    }
    assert(ready, 'PHP server did not become ready.');
    let executablePath = process.env.BROWSER_EXECUTABLE || chromium.executablePath();
    if (!existsSync(executablePath)) {
        const cache = join(homedir(), '.cache/ms-playwright');
        executablePath = readdirSync(cache).filter((name) => /^chromium_headless_shell-\d+$/.test(name))
            .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
            .map((name) => join(cache, name, 'chrome-headless-shell-linux64/chrome-headless-shell'))
            .find(existsSync);
    }
    browser = await chromium.launch({
        executablePath, headless: true,
        env: { ...process.env, LD_LIBRARY_PATH: [join(homedir(), '.local/share/ravu-browser-deps/usr/lib/x86_64-linux-gnu'), process.env.LD_LIBRARY_PATH].filter(Boolean).join(':') },
    });
    page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const check = async (locator, text) => {
        await locator.waitFor({ state: 'visible' });
        assert.equal(await locator.inputValue(), text);
    };
    const openBusiness = async () => {
        await page.getByRole('button', { name: 'Business Registration', exact: false }).first().click();
        await page.locator('#biz-name').waitFor({ state: 'visible' });
    };
    await page.goto(`${origin}/login`);
    await page.locator('input[type=email]').fill('browser-partner@example.test');
    await page.locator('input[type=password]').fill('BrowserTestPassword123');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.waitForURL('**/partner-dashboard');
    await openBusiness();
    await page.locator('#biz-name').fill('Browser Test Garage');
    const category = page.locator('#biz-category');
    await category.click();
    await page.getByRole('listbox', { name: 'Business type' }).waitFor();
    assert.deepEqual(await page.getByRole('listbox', { name: 'Business type' }).getByRole('option').allTextContents(), ['Browser database category']);
    await page.getByPlaceholder('Search or type a type…').fill('database');
    await page.getByRole('option', { name: 'Browser database category', exact: true }).click();
    const tin = page.locator('#biz-tin');
    await tin.pressSequentially('123456789');
    await check(tin, '123-456-789');
    await tin.press('Backspace');
    await check(tin, '123-456-78');
    await tin.press('9');
    await check(tin, '123-456-789');
    await tin.fill('987-654-321');
    await check(tin, '987-654-321');
    await tin.fill('123456789');
    await check(tin, '123-456-789');
    await tin.evaluate((field) => field.setSelectionRange(4, 4));
    await tin.press('Backspace');
    await check(tin, '124-567-89');
    await tin.press('3');
    await check(tin, '123-456-789');
    await tin.evaluate((field) => field.setSelectionRange(3, 3));
    await tin.press('Delete');
    await check(tin, '123-567-89');
    await tin.press('4');
    await check(tin, '123-456-789');
    await page.locator('#biz-phone').fill('0712 345 678');
    await page.locator('#biz-area').selectOption('DSM');
    await page.locator('#biz-address').fill('Browser test street');
    await page.getByText('These details are correct, and RAVU may check them').click();
    await tin.fill('12345678');
    await page.getByRole('button', { name: 'Register business', exact: true }).click();
    await page.locator('#biz-tin-error').waitFor();
    assert.match(await page.locator('#biz-tin-error').innerText(), /9 digits/);
    await tin.fill('123456789');
    await page.getByRole('button', { name: 'Register business', exact: true }).click();
    await page.getByRole('button', { name: 'Save changes', exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.id === 'business-documents-title');
    assert.match(await page.locator('[aria-current=step]').innerText(), /Required documents/);
    console.log('PASS: database category, TIN formatting and advancement to document upload');

    const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n');
    const uploads = [['tin_certificate', 'TIN certificate', 'tin-certificate.pdf'], ['business_licence', 'Business licence', 'business-licence.pdf'], ['brela_registration', 'BRELA registration', 'brela-registration.pdf']];
    for (const [type, label, name] of uploads) {
        const response = page.waitForResponse((res) => res.url().endsWith(`/partner/business/documents/${type}`) && res.request().method() === 'POST');
        await page.getByLabel(`Upload ${label}`, { exact: true }).setInputFiles({ name, mimeType: 'application/pdf', buffer: pdf });
        const uploaded = await response;
        assert.equal(uploaded.status(), 200, await uploaded.text());
        await page.getByText(name, { exact: false }).waitFor();
    }
    const verifyDocuments = async () => {
        for (const [, label, name] of uploads) {
            const row = page.locator('li').filter({ has: page.getByText(name, { exact: false }) }).last();
            await row.waitFor();
            const href = await row.getByRole('link', { name: 'View', exact: true }).getAttribute('href');
            const response = await page.request.get(`${origin}${href}`);
            assert.equal(response.status(), 200, `${label} download`);
            assert.match(response.headers()['content-type'], /application\/pdf/);
            assert.deepEqual(await response.body(), pdf);
        }
    };
    await verifyDocuments();
    await page.reload();
    await openBusiness();
    assert.equal((await category.innerText()).trim(), 'Browser database category');
    await check(tin, '123-456-789');
    await verifyDocuments();
    await page.locator('#biz-name').fill('Browser Test Garage Updated');
    const saved = page.waitForResponse((res) => res.url().endsWith('/partner/business') && res.request().method() === 'POST');
    await page.getByRole('button', { name: 'Save changes', exact: true }).click();
    assert.equal((await saved).status(), 302);
    await page.getByText('Business details saved. RAVU will review the changes.', { exact: false }).waitFor();
    await page.reload();
    await openBusiness();
    await check(page.locator('#biz-name'), 'Browser Test Garage Updated');
    await verifyDocuments();
    await page.getByRole('button', { name: 'Branches & Stations', exact: false }).first().click();
    await page.getByLabel('Same TIN as the business', { exact: true }).first().uncheck();
    await page.locator('#b0-tin').fill('987654321');
    await check(page.locator('#b0-tin'), '987-654-321');
    await openBusiness();
    await verifyDocuments();
    assert.deepEqual(errors, [], 'Browser errors');
    await page.screenshot({ path: join(run, 'registration-complete.png'), fullPage: true });
    console.log('PASS: required and supporting documents persist after reload and business edits; private downloads retain their exact contents');
    console.log('PASS: incomplete TIN rejected, separator edits work, and branch TIN uses the same format');
    console.log(`Browser test artifacts: ${run}`);
} catch (error) {
    await page?.screenshot({ path: join(run, 'registration-failure.png'), fullPage: true }).catch(() => {});
    console.error(`Browser failure artifacts: ${run}`);
    throw error;
} finally {
    await browser?.close();
    server.kill();
    log.end();
}
