import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const target = process.argv[2];
const extraArgs = process.argv.slice(3);

const PLAYWRIGHT_CHROMIUM_SHELL = '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';
const customChrome =
  process.env.CHROME_PATH ||
  (fs.existsSync(PLAYWRIGHT_CHROMIUM_SHELL) ? PLAYWRIGHT_CHROMIUM_SHELL : null);

let binName;
let baseArgs = [];

if (target === 'devtools') {
  binName = 'chrome-devtools-mcp';
  baseArgs = ['--no-usage-statistics'];
  if (customChrome) {
    baseArgs.push(
      '--executablePath',
      customChrome,
      '--headless',
      '--isolated',
      '--chromeArg=--no-sandbox',
      '--chromeArg=--disable-dev-shm-usage',
    );
  }
} else if (target === 'playwright') {
  binName = 'playwright-mcp';
  if (customChrome) {
    baseArgs.push(
      '--executable-path',
      customChrome,
      '--headless',
      '--isolated',
      '--no-sandbox',
    );
  }
} else {
  console.error('Usage: node scripts/run-mcp.mjs <devtools|playwright> [extra-args...]');
  process.exit(1);
}

const localBin = path.resolve('node_modules', '.bin', process.platform === 'win32' ? `${binName}.cmd` : binName);
const command = fs.existsSync(localBin) ? localBin : binName;

const child = spawn(command, [...baseArgs, ...extraArgs], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

child.on('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 0);
});
