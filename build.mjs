// Copies the page and the code it uses to dist/. No bundler needed.
import { cpSync, existsSync, readdirSync, rmSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true });
cpSync('web', 'dist', { recursive: true });
for (const f of readdirSync('src')) cpSync('src/' + f, 'dist/' + f);
const yaml = 'node_modules/js-yaml/dist/browser/js-yaml.esm.min.mjs';
if (existsSync(yaml)) cpSync(yaml, 'dist/js-yaml.mjs');
console.log('Built dist/');
