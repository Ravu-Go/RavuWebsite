# Business registration browser test

Run with PHP (including PDO SQLite), installed Composer/npm dependencies and a cached
Playwright Chromium browser:

```sh
npm run build
npm run test:browser:registration
```

The test starts a local PHP server on a free loopback port and launches headless Chromium.
It creates a fresh database and private storage under `/tmp/ravu-registration-browser-*`.
It logs in as a fixture partner, checks database-backed categories, TIN formatting and
validation, advancement to document uploads, required and optional uploads, and retention
after edits and reloads. Downloads are compared byte for byte. Branch TIN formatting is
also checked. The final screenshot and server log remain in the printed artifact directory.
It sends no email and disables automatic licence OCR; licence verification is covered by
the separate PHP feature tests. It does not access staging or production accounts/data.

`BROWSER_EXECUTABLE` can select a Chromium executable. Otherwise the test uses the installed
Playwright browser or the newest cached headless Chromium. Install browser system
requirements with your OS package manager. On Ubuntu, `libasound2t64` provides
`libasound.so.2`. If sudo is unavailable, a user-owned install works:

```sh
mkdir -p /tmp/ravu-browser-library
cd /tmp/ravu-browser-library
apt-get download libasound2t64
mkdir -p "$HOME/.local/share/ravu-browser-deps"
dpkg-deb -x libasound2t64_*.deb "$HOME/.local/share/ravu-browser-deps"
```

The test adds that directory's `usr/lib/x86_64-linux-gnu` to Chromium's library path,
retaining any existing `LD_LIBRARY_PATH`. No global library changes are needed.

## Homepage member-network browser test

Run after building the site:

```sh
npm run build
BROWSER_EXECUTABLE=/path/to/chromium npm run test:browser:home-member-network
```

The test starts an isolated temporary SQLite-backed site, checks the homepage's section
order and interactive member-network selection, and verifies there is no horizontal
overflow at 390px. It does not use staging or production data.
