#!/usr/bin/env node
// terraform show -json plan.out | terraform-plan-review [--markdown] [--warn-only]
import { readFileSync } from 'node:fs';
import { ACTIONS, LEVELS, headline, markdown, review } from './src/review.mjs';
const args = process.argv.slice(2), file = args.find(a => !a.startsWith('--'));
let r;
try { r = review(JSON.parse(readFileSync(!file || file === '-' ? 0 : file, 'utf8'))); }
catch (e) { console.error(e instanceof SyntaxError ? 'This is not JSON. Use: terraform show -json plan.out' : e.message); process.exit(2); }
if (args.includes('--markdown')) console.log(markdown(r));
else {
  console.log(`${headline(r)}\n`);
  for (const f of r.findings) console.log(`${LEVELS[f.level].padEnd(14)} ${f.address}\n  ${f.message}. ${f.why}\n`);
  for (const x of r.resources) console.log(`${ACTIONS[x.action].padEnd(8)} ${x.address}`);
}
process.exit(!args.includes('--warn-only') && r.findings.some(f => f.level === 'stop') ? 1 : 0);
