import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const urlArg = args.find((a) => a.startsWith('--url='));
const themesArg = args.find((a) => a.startsWith('--themes='));
const failOnViolations = !args.includes('--no-fail');

const targetUrl = urlArg ? urlArg.slice('--url='.length) : 'http://127.0.0.1:3000';
const themes = themesArg
  ? themesArg.slice('--themes='.length).split(',').filter(Boolean)
  : ['light', 'dark', 'halloween'];

const axeSourcePath = path.resolve('node_modules/axe-core/axe.min.js');
if (!fs.existsSync(axeSourcePath)) {
  console.error('axe-core is not installed. Run npm install first.');
  process.exit(1);
}

const reportDir = path.resolve('.audit-reports');
fs.mkdirSync(reportDir, { recursive: true });

const viewports = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'mobile', width: 390, height: 844 },
];

const sessionName = `axe-audit-${process.pid}`;
const cli = (cliArgs, allowFail = false) => {
  try {
    return execFileSync('playwright-cli', [`-s=${sessionName}`, ...cliArgs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 30000,
    });
  } catch (err) {
    if (allowFail) return '';
    throw err;
  }
};

const reports = [];
let totalViolations = 0;

try {
  cli(['open', '--browser=chromium', targetUrl]);

  for (const vp of viewports) {
    cli(['resize', String(vp.width), String(vp.height)]);

    for (const theme of themes) {
      const code = `async (page) => {
        await page.evaluate((t) => {
          window.localStorage.setItem('lattice-workspace-theme', t);
        }, ${JSON.stringify(theme)});
        await page.reload({ waitUntil: 'networkidle' });
        await page.waitForSelector('[role="grid"], .rdg', { timeout: 10000 }).catch(() => {});
        await page.addScriptTag({ path: ${JSON.stringify(axeSourcePath)} });
        const result = await page.evaluate(async () => {
          return await window.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
          });
        });
        return JSON.stringify({
          violations: result.violations.map((v) => ({
            id: v.id,
            impact: v.impact,
            description: v.description,
            helpUrl: v.helpUrl,
            nodes: v.nodes.slice(0, 8).map((n) => ({
              target: n.target,
              failureSummary: n.failureSummary,
              html: n.html.slice(0, 220),
            })),
            totalNodes: v.nodes.length,
          })),
          passes: result.passes.length,
          incomplete: result.incomplete.length,
        });
      }`;

      const output = cli(['run-code', code]);
      const match = output.match(/### Result\s+([\s\S]*?)(?:\n### |\s*$)/);
      if (!match) {
        throw new Error(`Failed to extract axe-core JSON for ${vp.name}/${theme}. Raw output:\n${output}`);
      }
      const rawVal = JSON.parse(match[1].trim());
      const parsed = typeof rawVal === 'string' ? JSON.parse(rawVal) : rawVal;
      totalViolations += parsed.violations.length;
      reports.push({
        viewport: vp.name,
        width: vp.width,
        height: vp.height,
        theme,
        ...parsed,
      });

      console.log(
        `[axe-core] ${vp.name} (${vp.width}x${vp.height}) / theme=${theme}: ` +
          `${parsed.violations.length} violation rules (${parsed.passes} passes, ${parsed.incomplete} incomplete)`
      );
      for (const v of parsed.violations) {
        console.log(`  - [${v.impact}] ${v.id} (${v.totalNodes} nodes): ${v.description}`);
        for (const n of v.nodes.slice(0, 3)) {
          console.log(`      target=${n.target.join(' ')} | ${n.html}`);
        }
      }
    }
  }
} finally {
  cli(['close'], true);
}

const outFile = path.join(reportDir, 'axe-report.json');
fs.writeFileSync(outFile, JSON.stringify({ url: targetUrl, generatedAt: new Date().toISOString(), reports }, null, 2));
console.log(`\nSaved axe-core report to ${path.relative(process.cwd(), outFile)}`);

if (failOnViolations && totalViolations > 0) {
  process.exit(1);
}
