import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('--url='));
const presetArg = args.find((a) => a.startsWith('--preset='));

const targetUrl = urlArg ? urlArg.slice('--url='.length) : 'http://127.0.0.1:3000';
const preset = presetArg ? presetArg.slice('--preset='.length) : 'both';

const PLAYWRIGHT_CHROMIUM_SHELL = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const chromePath =
  process.env.CHROME_PATH ||
  (fs.existsSync(PLAYWRIGHT_CHROMIUM_SHELL) ? PLAYWRIGHT_CHROMIUM_SHELL : '');

const reportDir = path.resolve('.audit-reports');
fs.mkdirSync(reportDir, { recursive: true });

const lhBin = path.resolve(
  'node_modules',
  '.bin',
  process.platform === 'win32' ? 'lighthouse.cmd' : 'lighthouse'
);

const presetsToRun = preset === 'both' ? ['desktop', 'mobile'] : [preset];

for (const mode of presetsToRun) {
  const baseOut = path.join(reportDir, `lighthouse-${mode}`);
  const lhArgs = [
    targetUrl,
    '--only-categories=performance,accessibility,best-practices,seo',
    '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader',
    '--output=json',
    '--output=html',
    `--output-path=${baseOut}`,
    '--quiet',
  ];
  if (mode === 'desktop') {
    lhArgs.push('--preset=desktop');
  }

  console.log(`Running Lighthouse (${mode}) against ${targetUrl}...`);
  execFileSync(lhBin, lhArgs, {
    stdio: 'inherit',
    env: {
      ...process.env,
      ...(chromePath ? { CHROME_PATH: chromePath } : {}),
    },
    timeout: 90000,
  });

  const jsonPath = `${baseOut}.report.json`;
  const report = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const scores = Object.values(report.categories)
    .map((c) => `${c.title}: ${Math.round((c.score || 0) * 100)}`)
    .join(' | ');
  console.log(`[Lighthouse ${mode}] ${scores}`);

  const failing = Object.entries(report.audits)
    .filter(([, a]) => a.score !== null && a.score < 0.9)
    .sort((a, b) => (a[1].score ?? 1) - (b[1].score ?? 1));

  for (const [id, audit] of failing.slice(0, 12)) {
    console.log(`  - [${Math.round((audit.score ?? 0) * 100)}] ${id}: ${audit.title}${audit.displayValue ? ` (${audit.displayValue})` : ''}`);
  }
  console.log(`  HTML report: ${path.relative(process.cwd(), `${baseOut}.report.html`)}`);
}
