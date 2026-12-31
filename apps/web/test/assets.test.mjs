import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const SRC_DIR = path.resolve(import.meta.dirname, '..', 'src');
const ICONS_DIR = path.resolve(import.meta.dirname, '..', 'public', 'assets', 'icons');

async function collectFiles(dir) {
  const entries = await fs.readdir(dir, {withFileTypes: true});
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(full)));
    } else if (/\.(js|jsx|ts|tsx|mjs)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

test('all /assets/icons/*.svg referenced in apps/web/src exist in public/assets/icons', async () => {
  const files = await collectFiles(SRC_DIR);
  const referenced = new Set();
  for (const file of files) {
    const content = await fs.readFile(file, 'utf8');
    for (const match of content.matchAll(/\/assets\/icons\/([a-z0-9-]+\.svg)/g)) {
      referenced.add(match[1]);
    }
  }
  assert.ok(referenced.size >= 18, `Expected at least 18 referenced icons, found ${referenced.size}`);

  for (const icon of referenced) {
    const iconPath = path.join(ICONS_DIR, icon);
    const svg = await fs.readFile(iconPath, 'utf8');
    assert.match(svg, /<svg\b/, `${icon} must be a valid SVG`);
  }
});
