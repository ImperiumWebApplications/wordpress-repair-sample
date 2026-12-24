// Runs the tests side by side, each on its own copy, and saves what they saw in evidence/parts.
//   node tests/run.mjs            all of them; speed comes last and alone, so that nothing disturbs the clock
//   node tests/run.mjs contact    only the parts whose name begins with that
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { HOME } from '../run/site.mjs';

const TOGETHER = [['update'], ['backup', 'repaired'], ['contact', 'repaired'], ['messages', 'repaired'], ['wayback'], ['everyday', 'found'], ['everyday', 'repaired'], ['stranger', 'found'], ['stranger', 'repaired'], ['contact', 'found'], ['backup', 'found'], ['halfItem', 'found'], ['halfItem', 'repaired'], ['database', 'found'], ['database', 'repaired'], ['commands', 'repaired']];
const BROWSER = [['widths', 'found'], ['widths', 'repaired'], ['people', 'found'], ['people', 'repaired'], ['pictures', 'found'], ['pictures', 'repaired']];
const CONNECTION = [['weight', 'found'], ['weight', 'repaired']]; // mostly waiting for the slowed connection
const ALONE = [['speed']];
const only = process.argv[2] ?? '';
const out = path.join(HOME, 'evidence/parts'); fs.mkdirSync(out, { recursive: true });
let failed = 0;
const run = (args) => new Promise((done) => {
  const name = args.join('-'), from = performance.now();
  const browser = [...BROWSER, ...CONNECTION].includes(args);
  execFile(browser ? 'python3' : 'node', browser ? [path.join(HOME, 'tests/browser.py'), args[1], args[0]] : [path.join(HOME, 'tests/parts.mjs'), ...args], { cwd: HOME, maxBuffer: 1e8 }, (error, stdout, stderr) => {
    const seconds = ((performance.now() - from) / 1000).toFixed(1);
    if (error) { failed++; console.log(`FAILED  ${name} after ${seconds} s\n${stderr.slice(0, 1500)}`); } else { fs.writeFileSync(path.join(out, `${name}.json`), stdout); console.log(`done    ${name} ${seconds} s`); }
    done();
  });
});
const wanted = (list) => list.filter((a) => a.join('-').startsWith(only));
// At most eight at the same time, the longest first, so the computer stays usable.
const queue = [...wanted(TOGETHER), ...wanted(BROWSER)];
await Promise.all(Array.from({ length: 8 }, async () => { while (queue.length) await run(queue.shift()); }));
await Promise.all(wanted(CONNECTION).map(run));
for (const a of wanted(ALONE)) await run(a);
process.exit(failed ? 1 : 0);
