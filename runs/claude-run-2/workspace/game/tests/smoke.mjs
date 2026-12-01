#!/usr/bin/env node
// Headless visual + runtime smoke test for the Belfry demo.
//   node game/tests/smoke.mjs            -> screenshots + console-error check
//   node game/tests/smoke.mjs --full     -> also lets the autopilot bot play the whole fight
// Needs playwright-core and a Chromium. Resolution order for playwright-core:
//   $PLAYWRIGHT_CORE (absolute path to the package dir), then normal node resolution.
// Chromium: $CHROMIUM, else /usr/bin/chromium, else Playwright's own download.
// Exits 0 with a SKIP message if playwright-core is unavailable (zero-dependency
// checks live in check-static.mjs).
import http from 'node:http';
import { readFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, extname, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');               // workspace root (game/ is served under it)
const shotDir = join(here, '..', 'screenshots');
const FULL = process.argv.includes('--full');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7);

let pw;
try {
  pw = process.env.PLAYWRIGHT_CORE
    ? await import(pathToFileURL(join(process.env.PLAYWRIGHT_CORE, 'index.mjs')).href)
    : await import('playwright-core');
} catch (e) {
  console.log('SKIP: playwright-core not installed (npm i playwright-core, or set PLAYWRIGHT_CORE). Static checks: node game/tests/check-static.mjs');
  process.exit(0);
}
const chromium = pw.chromium || pw.default?.chromium;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.md': 'text/markdown' };
const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    let p = normalize(decodeURIComponent(url.pathname)).replace(/^([/\\])+/, '');
    if (p.includes('..')) { res.writeHead(403); return res.end(); }
    let f = join(root, p);
    if ((await stat(f).catch(() => null))?.isDirectory()) f = join(f, 'index.html');
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404); res.end('not found'); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/game/`;

const exe = process.env.CHROMIUM || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined);
const browser = await chromium.launch({
  executablePath: exe,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
await mkdir(shotDir, { recursive: true });

const problems = [];
// Game-time aware wait: SwiftShader may render at 1-4 fps, so wall-clock waits
// are meaningless. We wait until the game's own clock has advanced `gameT` s.
async function waitGame(pg, gameT, maxMs = 240000) {
  const t0 = await pg.evaluate(() => window.__belfry ? window.__belfry.G.t : 0);
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    const t = await pg.evaluate(() => window.__belfry ? window.__belfry.G.t : 0);
    if (t - t0 >= gameT) return true;
    await pg.waitForTimeout(250);
  }
  return false;
}

async function page(name, query, { w = 1024, h = 640, wait = 1000, gameT = 0, action = null, file = 'index.html', frameGame = false } = {}) {
  if (ONLY && !ONLY.split(',').some((o) => name.includes(o))) return null;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  pg.on('requestfailed', (r) => errs.push('requestfailed: ' + r.url()));
  await pg.goto(base + file + (query ? '?' + query : ''), { waitUntil: 'load' });
  await pg.waitForFunction(() => window.__belfry || document.querySelector('iframe'), null, { timeout: 30000 }).catch(() => errs.push('timeout: game never booted'));
  if (action) await action(pg);
  if (gameT > 0) {
    const target = frameGame ? pg.frames().find((f) => f !== pg.mainFrame()) : pg;
    if (!(await waitGame(target, gameT))) errs.push('timeout waiting for game time');
  }
  await pg.waitForTimeout(wait);
  const shot = join(shotDir, name + '.png');
  await pg.screenshot({ path: shot });
  const info = await pg.evaluate(() => window.__belfry ? { state: window.__belfry.state(), fps: window.__belfry.fps(), errors: window.__belfry.errors } : null).catch(() => null);
  if (info && info.errors && info.errors.length) errs.push(...info.errors.map((e) => 'game: ' + e));
  await ctx.close();
  const tag = errs.length ? 'FAIL' : 'ok  ';
  console.log(`${tag} ${name.padEnd(22)} ${info ? JSON.stringify(info.state) + ' fps=' + (info.fps || 0).toFixed(1) : ''}`);
  for (const e of errs) { console.log('       ' + e); problems.push(name + ': ' + e); }
  return info;
}

// (a) title, (b) active combat, (c) skill VFX, (d) HUD layout, plus extras
await page('01-title', '', { gameT: 1.0 });
await page('02-hounds-combat', 'debug=hounds&bot=1', { gameT: 4.0, wait: 0 });
await page('03-boss-telegraph', 'debug=combat', { gameT: 0.75, wait: 0 });
await page('03b-tongue-sweep-windup', 'debug=sweep', { gameT: 0.85, wait: 0 });
await page('03c-dissonant-toll', 'debug=dissonant', { gameT: 2.25, wait: 0 });
await page('04-gold-seam-vfx', 'debug=seam', { gameT: 0.95, wait: 0 });
await page('05-yobitsugi-activation', 'debug=yobi', { gameT: 3.3, wait: 0 });
await page('05b-yobitsugi-slash', 'debug=yobi', { gameT: 4.55, wait: 0 });
await page('06-hud-960x600', 'debug=p2', { w: 960, h: 600, gameT: 3.0, wait: 0 });
await page('07-win-moment', 'debug=win', { gameT: 1.0, wait: 0 });
await page('07b-win-appraisal', 'debug=win', { gameT: 2.9, wait: 0 });
await page('08-win-card', 'debug=win', { gameT: 5.6, wait: 400 });
await page('09-lose-card', 'debug=lose', { gameT: 3.2, wait: 400 });
await page('10-iframe-sandbox', '', {
  file: 'tests/iframe.html', w: 1100, h: 720, gameT: 3.0, frameGame: true, wait: 0,
  action: async (pg) => {
    const fr = pg.frameLocator('#game');
    await fr.locator('#start').click({ timeout: 60000 });
  },
});

if (FULL) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 500 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  pg.on('pageerror', (e) => errs.push(e.message));
  await pg.goto(base + 'index.html?debug=hounds&bot=1&timescale=6&lowfx=1');
  await pg.waitForFunction(() => window.__belfry, null, { timeout: 30000 });
  const t0 = Date.now();
  let st = null;
  let lastLog = 0;
  while (Date.now() - t0 < 900000) {
    st = await pg.evaluate(() => ({ ...window.__belfry.state(), t: +window.__belfry.G.t.toFixed(1) }));
    if (Date.now() - lastLog > 20000) { lastLog = Date.now(); console.log('  bot', JSON.stringify(st)); }
    if (st.mode === 'won' || st.mode === 'lost') break;
    await pg.waitForTimeout(2000);
  }
  await pg.waitForTimeout(1500);
  await pg.screenshot({ path: join(shotDir, '11-bot-full-run.png') });
  if (st && st.mode === 'won') {
    // the real end-of-fight appraisal card (true run stats), shown ~5.6 game-seconds after the last seal
    const tWon = await pg.evaluate(() => window.__belfry.G.t);
    await pg.waitForFunction((t0) => window.__belfry.G.t > t0 + 6 || !document.getElementById('end').hidden, tWon, { timeout: 120000 });
    await pg.setViewportSize({ width: 1024, height: 640 });
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: join(shotDir, '12-bot-win-card.png') });
  }
  console.log(`full  bot run -> ${JSON.stringify(st)} in ${((Date.now() - t0) / 1000).toFixed(0)}s real`);
  if (!st || st.mode !== 'won') problems.push('bot full run did not win: ' + JSON.stringify(st));
  for (const e of errs) problems.push('full: ' + e);
  await ctx.close();
}

await browser.close();
server.close();
if (problems.length) { console.log(`\n${problems.length} problem(s)`); process.exit(1); }
console.log('\nall smoke checks passed; screenshots in game/screenshots/');
