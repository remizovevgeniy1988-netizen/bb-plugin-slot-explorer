// Exercises the context-gated slots (8, 13–16, 18, 19, 21–23) in a real bb
// window. Run after `bb slot-explorer probe-form <threadId>` and after sending
// a message containing `::slot-badge` and a ```slotexplorer fence.
const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');
const { chromium } = require(
  process.env.PLAYWRIGHT_CORE || '/home/ref/.claude/skills/gstack/node_modules/playwright-core',
);

const BASE = process.env.BB_BASE_URL || 'http://127.0.0.1:38886';
const THREAD =
  process.env.BB_THREAD_URL ||
  `${BASE}/projects/proj_5c84gsyd97/threads/thr_pc3uj3j4sd`;
const THREAD_ID = process.env.BB_THREAD_ID || 'thr_pc3uj3j4sd';
const OUT = process.env.OUT || 'verification/context.json';
const CHROME =
  process.env.CHROME_PATH ||
  '/home/ref/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const KNOWN_WARNING = 'experimental_ThreadActionsMenu';

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1600, height: 950 } });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400));
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e.message).slice(0, 400)));

  await page.goto(THREAD, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForTimeout(2500);

  const text = () => page.locator('body').innerText();
  const badges = () =>
    page.locator('[data-slot-explorer]').evaluateAll((els) =>
      [...new Set(els.map((e) => e.getAttribute('data-slot-explorer')))].sort((a, b) => +a - +b),
    );

  const result = { thread: THREAD, observed: {}, errors: [] };
  let body = await text();
  result.observed.initialBadges = await badges();

  const scrollTimeline = async (dy, steps) => {
    for (let i = 0; i < steps; i++) {
      await page.mouse.move(820, 430);
      await page.mouse.wheel(0, dy);
      await page.waitForTimeout(90);
    }
  };

  await scrollTimeline(1600, 40);
  let max16 = 0;
  let saw14 = false;
  let saw15 = false;
  let saw13 = false;
  for (let i = 0; i < 40; i++) {
    await page.mouse.move(820, 430);
    await page.mouse.wheel(0, -1400);
    await page.waitForTimeout(110);
    const seen = await text();
    max16 = Math.max(max16, await page.locator('[aria-label="#16 Message"]').count());
    saw14 = saw14 || /#14\s+message-directives/.test(seen);
    saw15 = saw15 || /#15\s+code-fence-renderers/.test(seen);
    saw13 = saw13 || /#13\b/.test(seen);
  }
  result.observed['14_directive'] = saw14;
  result.observed['15_codeFence'] = saw15;
  result.observed['13_timelineRow'] = saw13;
  result.observed['16_messageActions'] = max16;
  await scrollTimeline(1600, 40);
  body = await text();

  const rowMenus = page.locator('button[aria-label="Действия с диалогом"], button[aria-label="Thread actions"]');
  let saw9 = false;
  for (let i = 0; i < (await rowMenus.count()); i++) {
    const button = rowMenus.nth(i);
    if ((await button.innerText()).trim() !== '⋯') continue;
    try {
      await button.click({ timeout: 3000 });
      await page.waitForTimeout(350);
      body = await text();
      saw9 = saw9 || /#9/.test(body);
      if (saw9) break;
      await page.keyboard.press('Escape');
    } catch (e) {
      /* keep probing */
    }
  }
  result.observed['9_menuAction'] = saw9;
  await page.keyboard.press('Escape');

  const splitMore = page
    .locator('button[aria-label="Дополнительные действия"], button[aria-label="More actions"]')
    .first();
  if ((await splitMore.count()) > 0) {
    try {
      await splitMore.click({ timeout: 4000 });
      await page.waitForTimeout(400);
      body = await text();
      result.observed['8_headerButton'] = /#8\b/.test(body);
      await page.keyboard.press('Escape');
    } catch (e) {
      result.observed['8_headerButton'] = `open failed: ${String(e.message).slice(0, 100)}`;
    }
  } else {
    result.observed['8_headerButton'] = 'no header split menu';
  }

  body = await text();
  try {
    execSync(`bb slot-explorer probe-form ${THREAD_ID}`, { stdio: 'ignore', timeout: 20000 });
    await page.waitForTimeout(1500);
  } catch (e) {
    /* the form may already be open */
  }
  body = await text();
  result.observed['18_form'] = /#18 Slot Explorer probe/.test(body);
  const submit = page.locator('button:text-is("Submit")');
  if (result.observed['18_form'] && (await submit.count()) > 0) {
    try {
      await submit.last().click({ timeout: 5000, force: true });
      await page.waitForTimeout(1500);
      await scrollTimeline(1600, 40);
      body = await text();
  result.observed['13_timelineRow'] = /#13\b/.test(body);
    } catch (e) {
      result.observed['13_timelineRow'] = `submit failed: ${String(e.message).slice(0, 120)}`;
    }
  } else if (!result.observed['13_timelineRow']) {
    result.observed['13_timelineRow'] = 'no submit button in form';
  }

  const panel = page
    .locator('button[aria-label^="Показать правую панель"], button[aria-label^="Show right panel"]')
    .first();
  if ((await panel.count()) > 0) {
    try {
      await panel.click({ timeout: 5000 });
      await page.waitForTimeout(900);
    } catch (e) {
      /* panel may already be open */
    }
  }
  body = await text();
  result.observed['19_infoRow'] = /#19\s+thread-info/.test(body);
  result.observed['22_sidePanelTab'] = /#22 Slot tab/.test(body);

  const slotTab = page.getByText('#22 Slot tab', { exact: false }).first();
  if ((await slotTab.count()) > 0) {
    try {
      await slotTab.click({ timeout: 4000 });
      await page.waitForTimeout(600);
    } catch (e) {
      /* the tab may already be selected */
    }
  }
  const openProbe = page.getByRole('button', { name: /Open probe\.slotexplorer/ });
  if ((await openProbe.count()) > 0) {
    try {
      await openProbe.click({ timeout: 5000 });
      await page.waitForTimeout(1200);
      result.observed['23_fileViewer'] = (await badges()).includes('23');
    } catch (e) {
      result.observed['23_fileViewer'] = `open failed: ${String(e.message).slice(0, 120)}`;
    }
  } else {
    result.observed['23_fileViewer'] = 'button not visible';
  }

  const browserNav = page.getByRole('button', { name: /^Browser/i });
  if ((await browserNav.count()) > 0) {
    try {
      await browserNav.first().click({ timeout: 5000 });
      await page.waitForTimeout(1000);
      result.observed['21_browserToolbar'] = (await badges()).includes('21');
    } catch (e) {
      result.observed['21_browserToolbar'] = `open failed: ${String(e.message).slice(0, 120)}`;
    }
  } else {
    result.observed['21_browserToolbar'] = 'no browser tab in this session';
  }

  result.observed.finalBadges = await badges();
  result.errors = [...new Set(errors)];
  result.unexpectedErrors = result.errors.filter((e) => !e.includes(KNOWN_WARNING));

  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
  await browser.close();
  if (result.unexpectedErrors.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
