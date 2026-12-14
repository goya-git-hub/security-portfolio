#!/usr/bin/env node
// Public-safe privacy and relative-link checker for both sites (site/ and portfolio/).
// Scans tracked sources and built outputs (HTML, scripts, Worker bundles, source maps,
// and extractable PDF text). Reports only the file path and finding category — never
// the matched value.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

// RFC 5737 documentation IPv4 prefixes are the only IPv4 literals permitted in public content.
const DOC_IPV4_PREFIXES = ['192.0.2.', '198.51.100.', '203.0.113.'];

// Approved synthetic or GitHub noreply email domains.
const APPROVED_EMAIL_SUFFIXES = [
  '@users.noreply.github.com',
  '@example.com',
  '@example.org',
  '@example.net',
  '@wexmoor.example',
];

const TEXT_EXTENSIONS = new Set([
  '.astro',
  '.cjs',
  '.css',
  '.html',
  '.js',
  '.json',
  '.jsonc',
  '.map',
  '.md',
  '.mjs',
  '.sh',
  '.svg',
  '.ts',
  '.tsx',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
]);

const TEXT_BASENAMES = new Set(['_headers', '_redirects', '.assetsignore', 'pre-commit']);

const SKIP_BASENAMES = new Set([
  'package-lock.json',
  'pnpm-lock.yaml',
  'yarn.lock',
  'worker-configuration.d.ts',
]);

// Narrow allowlist for upstream third-party package copyright comments inside Astro's compiler chunk.
const VENDOR_COMPILER_EMAILS = new Set(['bibig@me.com']);

const HOME_MAC_RE = /\/Users\/[^\s/\\'"`()<>[\]]+/g;
const HOME_LINUX_RE = /\/home\/[^\s/\\'"`()<>[\]]+/g;
const HOME_WIN_RE = /\b[A-Za-z]:\\Users\\(?!Public(?![^\s\\'"`()<>[\]]))[^\s\\'"`()<>[\]]+/gi;
const IPV4_RE = /(?<![\d.])(\d{1,3}(?:\.\d{1,3}){3})(?![\d.])/g;
const MAC_COLON_RE = /(?<![0-9A-Fa-f:-])[0-9A-Fa-f]{2}([:-])(?:[0-9A-Fa-f]{2}\1){4}[0-9A-Fa-f]{2}(?![0-9A-Fa-f:-])/g;
const MAC_DOT_RE = /(?<![0-9A-Fa-f.])[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}(?![0-9A-Fa-f.])/g;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;

function parseArgs(argv) {
  const opts = { sites: ['site', 'portfolio'], checkLinks: true, skipSources: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--site' && argv[i + 1]) {
      opts.sites = [argv[i + 1]];
      i += 1;
    } else if (arg === '--no-links') {
      opts.checkLinks = false;
    } else if (arg === '--dist-only') {
      opts.skipSources = true;
    }
  }
  return opts;
}

function isDisallowedIpv4(token, isServerBundle) {
  const parts = token.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map(Number);
  if (nums.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return false;
  if (DOC_IPV4_PREFIXES.some((prefix) => token.startsWith(prefix))) return false;
  // Third-party Astro/Cloudflare server runtime bundles may include neutral 0.0.0.0 / 127.0.0.1 defaults.
  if (isServerBundle && (token === '0.0.0.0' || token === '127.0.0.1')) return false;
  return true;
}

function isApprovedEmail(email, relFile) {
  const lower = email.toLowerCase();
  if (APPROVED_EMAIL_SUFFIXES.some((suffix) => lower.endsWith(suffix))) return true;
  if (/\/dist\/server\/chunks\/compiler_[^/]+\.mjs$/.test(relFile) && VENDOR_COMPILER_EMAILS.has(lower)) {
    return true;
  }
  return false;
}

function resolvePrivateTermsPath() {
  if (process.env.PRIVACY_TERMS_FILE) {
    return fs.existsSync(process.env.PRIVACY_TERMS_FILE) ? process.env.PRIVACY_TERMS_FILE : null;
  }
  const candidates = [
    path.join(os.homedir(), 'Security', 'lab-notes', 'private-terms.txt'),
    path.join(os.homedir(), 'lab-notes', 'private-terms.txt'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function loadPrivateTerms() {
  const isCI = process.env.CI === 'true' || process.env.CI === '1';
  const termsPath = resolvePrivateTermsPath();
  if (!termsPath) {
    if (isCI) {
      return { terms: [], complete: true, mode: 'ci-public-only' };
    }
    return { terms: [], complete: false, mode: 'local-missing-terms' };
  }
  const raw = fs.readFileSync(termsPath, 'utf8');
  const terms = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 2 && !line.startsWith('#'))
    .map((term) => term.toLowerCase());
  return { terms, complete: terms.length > 0, mode: 'local-with-terms' };
}

function decodePdfLiteralStrings(chunk) {
  const pieces = [];
  let i = 0;
  while (i < chunk.length) {
    if (chunk[i] === '(') {
      let depth = 1;
      let buf = '';
      i += 1;
      while (i < chunk.length && depth > 0) {
        const ch = chunk[i];
        if (ch === '\\' && i + 1 < chunk.length) {
          const next = chunk[i + 1];
          if (next === 'n') buf += '\n';
          else if (next === 'r') buf += '\r';
          else if (next === 't') buf += '\t';
          else buf += next;
          i += 2;
        } else if (ch === '(') {
          depth += 1;
          buf += ch;
          i += 1;
        } else if (ch === ')') {
          depth -= 1;
          if (depth > 0) buf += ch;
          i += 1;
        } else {
          buf += ch;
          i += 1;
        }
      }
      if (buf.trim()) pieces.push(buf);
    } else {
      i += 1;
    }
  }
  return pieces.join('\n');
}

function extractPdfText(filePath) {
  const buf = fs.readFileSync(filePath);
  const latin = buf.toString('latin1');
  const extracted = [decodePdfLiteralStrings(latin)];

  // Decompress any FlateDecode streams inside the PDF so compressed text is scanned too.
  let pos = 0;
  while (pos < buf.length) {
    const startIdx = buf.indexOf('stream', pos, 'latin1');
    if (startIdx === -1) break;
    let dataStart = startIdx + 6;
    if (buf[dataStart] === 0x0d && buf[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buf[dataStart] === 0x0a) dataStart += 1;
    const endIdx = buf.indexOf('endstream', dataStart, 'latin1');
    if (endIdx === -1) break;
    const slice = buf.subarray(dataStart, endIdx);
    try {
      const inflated = zlib.inflateSync(slice).toString('latin1');
      extracted.push(decodePdfLiteralStrings(inflated));
      extracted.push(inflated);
    } catch {
      // Non-Flate stream (e.g. font/image/raw stream): scan printable ASCII fallback.
      extracted.push(slice.toString('latin1'));
    }
    pos = endIdx + 9;
  }
  return extracted.join('\n');
}

function scanText(relFile, text, privateTerms, isServerBundle) {
  const findings = [];
  const seen = new Set();
  const add = (category) => {
    const key = `${relFile}::${category}`;
    if (!seen.has(key)) {
      seen.add(key);
      findings.push({ file: relFile, category });
    }
  };

  if (HOME_MAC_RE.test(text) || HOME_LINUX_RE.test(text) || HOME_WIN_RE.test(text)) {
    add('home-path');
  }
  HOME_MAC_RE.lastIndex = 0;
  HOME_LINUX_RE.lastIndex = 0;
  HOME_WIN_RE.lastIndex = 0;

  for (const m of text.matchAll(IPV4_RE)) {
    if (isDisallowedIpv4(m[1], isServerBundle)) {
      add('network-address');
      break;
    }
  }

  if (MAC_COLON_RE.test(text) || MAC_DOT_RE.test(text)) {
    add('network-address');
  }
  MAC_COLON_RE.lastIndex = 0;
  MAC_DOT_RE.lastIndex = 0;

  for (const m of text.matchAll(EMAIL_RE)) {
    if (!isApprovedEmail(m[0], relFile)) {
      add('unapproved-email');
      break;
    }
  }

  if (privateTerms.length > 0) {
    const lower = text.toLowerCase();
    for (const term of privateTerms) {
      if (lower.includes(term)) {
        add('private-term');
        break;
      }
    }
  }

  return findings;
}

function shouldScanFile(filePath) {
  const base = path.basename(filePath);
  if (SKIP_BASENAMES.has(base)) return false;
  if (TEXT_BASENAMES.has(base)) return true;
  const ext = path.extname(filePath).toLowerCase();
  return TEXT_EXTENSIONS.has(ext) || ext === '.pdf';
}

function walkDir(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkDir(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

function getTrackedSourceFiles(sites) {
  const out = execFileSync('git', ['ls-files'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const allowedPrefixes = ['company/', 'detections/', 'tools/', '.githooks/', ...sites.map((s) => `${s}/`)];
  return out
    .split(/\r?\n/)
    .filter(Boolean)
    .filter((rel) => {
      if (rel === 'tools/privacy-check.mjs') return false;
      if (!rel.includes('/')) return true;
      return allowedPrefixes.some((prefix) => rel.startsWith(prefix));
    })
    .map((rel) => path.join(REPO_ROOT, rel))
    .filter((abs) => fs.existsSync(abs) && shouldScanFile(abs));
}

function checkRelativeLinks(siteName) {
  const clientDir = path.join(REPO_ROOT, siteName, 'dist', 'client');
  const htmlFiles = walkDir(clientDir).filter((f) => f.endsWith('.html'));
  const broken = [];
  const attrRe = /\b(?:href|src)="([^"]+)"/g;

  for (const htmlFile of htmlFiles) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    const relHtml = path.relative(REPO_ROOT, htmlFile);
    for (const match of html.matchAll(attrRe)) {
      const target = match[1].trim();
      if (
        !target ||
        target.startsWith('#') ||
        target.startsWith('http://') ||
        target.startsWith('https://') ||
        target.startsWith('mailto:') ||
        target.startsWith('tel:') ||
        target.startsWith('data:')
      ) {
        continue;
      }
      const cleanPath = target.split('#')[0].split('?')[0];
      if (!cleanPath) continue;

      const resolvedBase = cleanPath.startsWith('/')
        ? path.join(clientDir, cleanPath.slice(1))
        : path.resolve(path.dirname(htmlFile), cleanPath);

      const candidates = [
        resolvedBase,
        path.join(resolvedBase, 'index.html'),
      ];
      const exists = candidates.some((c) => fs.existsSync(c) && fs.statSync(c).isFile());
      if (!exists) {
        broken.push({ file: relHtml, category: 'broken-relative-link' });
      }
    }
  }
  return broken;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { terms, complete, mode } = loadPrivateTerms();

  if (!complete) {
    console.error('Privacy check incomplete: local private terms list is missing or empty.');
    process.exit(2);
  }

  const filesToScan = [];
  if (!opts.skipSources) {
    filesToScan.push(...getTrackedSourceFiles(opts.sites));
  }

  for (const siteName of opts.sites) {
    const distDir = path.join(REPO_ROOT, siteName, 'dist');
    if (!fs.existsSync(distDir)) {
      console.error(`Privacy check failed: build output missing for ${siteName}/dist`);
      process.exit(1);
    }
    const distFiles = walkDir(distDir).filter(shouldScanFile);
    filesToScan.push(...distFiles);
  }

  const findings = [];
  let scannedCount = 0;

  for (const absPath of filesToScan) {
    const relFile = path.relative(REPO_ROOT, absPath);
    const isServerBundle = relFile.includes('/dist/server/');
    const text = absPath.toLowerCase().endsWith('.pdf')
      ? extractPdfText(absPath)
      : fs.readFileSync(absPath, 'utf8');
    scannedCount += 1;
    findings.push(...scanText(relFile, text, terms, isServerBundle));
  }

  if (opts.checkLinks) {
    for (const siteName of opts.sites) {
      findings.push(...checkRelativeLinks(siteName));
    }
  }

  if (findings.length > 0) {
    console.error(`Privacy check FAILED (${findings.length} finding(s); mode=${mode}, scanned=${scannedCount}):`);
    for (const f of findings) {
      console.error(`  ${f.file}  [${f.category}]`);
    }
    process.exit(1);
  }

  console.log(`Privacy check PASSED (mode=${mode}, sites=${opts.sites.join(',')}, scanned=${scannedCount}).`);
}

main();
