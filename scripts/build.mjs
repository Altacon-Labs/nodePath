import {cp, mkdir, rm} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root = new URL('../', import.meta.url);
const targetRel = process.argv[2] ? process.argv[2].replace(/\/?$/, '/') : 'dist/';
const output = new URL(targetRel, root);
const path = (base, relative) => fileURLToPath(new URL(relative, base));

await rm(output, {recursive: true, force: true});
await mkdir(path(output, 'assets/'), {recursive: true});
await cp(path(root, 'apps/web/public/'), path(output, 'assets/'), {recursive: true});
await cp(path(root, 'apps/web/index.html'), path(output, 'index.html'));
await cp(path(root, 'apps/web/auth.html'), path(output, 'auth.html'));
await cp(path(root, 'packages/mock-data/src/index.mjs'), path(output, 'assets/mock-data.mjs'));
console.log(`Production assets written to ${targetRel}`);