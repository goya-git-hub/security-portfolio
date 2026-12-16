// Exercise the same public routes in a clean build and after Cloudflare deploys.
// Live checks use fixed destinations and never receive a deployment token.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';

const sites = {
  portfolio: {
    origin: 'https://goya-portfolio.goya-is.workers.dev',
    routes: {
      '/': ['Goya', ...['overview', 'skills', 'evidence', 'roadmap', 'resume'].map(id => 'id="' + id + '"')],
      '/work/windows-troubleshooting/': ['Windows', 'Wexmoor'],
      '/work/directory-policy/': ['Group Policy', 'Wexmoor'],
      '/work/raid-recovery/': ['RAID', 'Wexmoor'],
      '/resume.pdf': ['%PDF-'],
      '/front-door.js': ['data-tablist'],
      '/styles.css': ['.masthead'],
    },
  },
  site: {
    origin: 'https://wexmoor.goya-is.workers.dev',
    routes: {
      '/': ['<title>Wexmoor', 'fictional organization'],
      '/product/': ['<title>Product | Wexmoor'],
      '/about/': ['<title>About | Wexmoor'],
      '/trust/': ['<title>Trust Center | Wexmoor'],
      '/styles.css': ['.masthead'],
    },
  },
};

async function published(url) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  assert.equal(response.status, 200, url + ' returned ' + response.status);
  return response.text();
}

async function verify(name, live) {
  const { origin, routes } = sites[name];
  for (const [path, markers] of Object.entries(routes)) {
    const asset = path.endsWith('/') ? path + 'index.html' : path;
    const body = live ? await published(origin + path)
      : await readFile(new URL('../../' + name + '/dist/client' + asset, import.meta.url), 'utf8');
    for (const marker of markers) assert.ok(body.includes(marker), name + path + ' missing ' + marker);
    if (path.endsWith('/')) {
      assert.match(body, /<main\b/);
      assert.doesNotMatch(body, /<style\b|\sstyle=|<script\b(?![^>]*\bsrc="\/)/i);
    }
  }
  console.log(name, live ? 'live' : 'build', Object.keys(routes).length, 'routes passed');
}

const target = process.argv[2];
if (target === 'live') {
  for (let attempt = 1; ; attempt++) {
    try {
      await Promise.all(Object.keys(sites).map(name => verify(name, true)));
      break;
    } catch (error) {
      if (attempt >= 3) throw error;
      console.warn(error.message);
      await pause(5000);
    }
  }
} else {
  assert.ok(Object.hasOwn(sites, target), 'Expected site, portfolio or live');
  await verify(target, false);
}
