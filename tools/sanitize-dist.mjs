#!/usr/bin/env node
// Replaces local build-machine repository paths that Astro/Wrangler embed in
// dist/server/ build metadata with a neutral placeholder (/repo), so local
// macOS/Linux/Windows builds never carry host home-directory paths in Worker
// server bundles.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const siteName = process.argv[2];
if (!siteName || !['site', 'portfolio'].includes(siteName)) {
  console.error('Usage: node tools/sanitize-dist.mjs <site|portfolio>');
  process.exit(1);
}

const serverDir = path.join(REPO_ROOT, siteName, 'dist', 'server');
if (!fs.existsSync(serverDir)) {
  console.error(`Server build directory not found: ${siteName}/dist/server`);
  process.exit(1);
}

const posixRoot = REPO_ROOT.split(path.sep).join('/');
const targets = [
  { from: `file://${posixRoot}`, to: 'file:///repo' },
  { from: posixRoot, to: '/repo' },
];
if (REPO_ROOT !== posixRoot) {
  targets.push({ from: REPO_ROOT, to: '/repo' });
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

let updated = 0;
for (const file of walk(serverDir)) {
  if (!file.endsWith('.mjs') && !file.endsWith('.js') && !file.endsWith('.json') && !file.endsWith('.map')) {
    continue;
  }
  const original = fs.readFileSync(file, 'utf8');
  let next = original;
  for (const { from, to } of targets) {
    if (next.includes(from)) {
      next = next.split(from).join(to);
    }
  }
  if (next !== original) {
    fs.writeFileSync(file, next, 'utf8');
    updated += 1;
  }
}

console.log(`Sanitized host paths in ${updated} file(s) under ${siteName}/dist/server.`);
