// Enables all 25 slots one by one in a real bb window and fails if a toggle
// stops working, the settings UI disappears, or a new console/page error appears.
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(
  process.env.PLAYWRIGHT_CORE || '/home/ref/.claude/skills/gstack/node_modules/playwright-core',
);

const BASE = process.env.BB_BASE_URL || 'http://127.0.0.1:38886';
const SETTINGS = `${BASE}/plugins/slot-explorer/slot-explorer`;
const OUT = process.env.OUT || 'verification/toggles.json';
const CHROME =
  process.env.CHROME_PATH ||
  '/home/ref/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const IDS = [
  'sidebar-navigation', 'nav-panel', 'thread-row-status', 'thread-row-metadata',
  'thread-list', 'sidebar-footer', 'thread-header-title', 'thread-header',
  'thread-actions', 'thread-header-row', 'thread-context-card', 'thread-rail',
  'timeline-renderers', 'message-directives', 'code-fence-renderers',
  'message-actions', 'message-metadata', 'pending-interaction', 'thread-info',
  'code-renderers', 'browser-toolbar', 'thread-panel', 'file-opener',
  'app-overlay', 'content-scripts',
];

async function main() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 400));
  });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + String(e.message).slice(0, 400)));

  await page.goto(SETTINGS, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.locator('input[id^="slot-toggle-"]').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(1200);

  const before = errors.length;
  await page.locator('button').filter({ hasText: 'all' }).filter({ hasNotText: 'Gallery' }).nth(1).click();
  await page.waitForTimeout(600);
  const disabledCount = await page.locator('input[id^="slot-toggle-"]:checked').count();

  const steps = [];
  let previous = errors.length;
  for (let n = 1; n <= 25; n++) {
    const box = page.locator(`input#slot-toggle-${n}`);
    await box.click({ timeout: 8000 });
    await page.waitForTimeout(350);
    steps.push({
      n,
      id: IDS[n - 1],
      checked: await box.isChecked(),
      toggles: await page.locator('input[id^="slot-toggle-"]').count(),
      newErrors: errors.slice(previous),
    });
    previous = errors.length;
  }

  const result = {
    settings: SETTINGS,
    toggles: await page.locator('input[id^="slot-toggle-"]').count(),
    checkedAfterDisableAll: disabledCount,
    steps,
    baselineErrors: errors.slice(0, before),
    totalErrors: errors.length,
  };
  result.failures = steps.filter(
    (step) => !step.checked || step.toggles !== 25 || step.newErrors.length > 0,
  );
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(
    JSON.stringify(
      {
        toggles: result.toggles,
        checkedAfterDisableAll: disabledCount,
        enabled: steps.filter((s) => s.checked).length,
        failures: result.failures.length,
        totalErrors: result.totalErrors,
        output: OUT,
      },
      null,
      2,
    ),
  );
  await browser.close();
  if (disabledCount !== 0 || result.failures.length > 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
