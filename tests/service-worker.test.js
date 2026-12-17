import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildServiceWorkerSource } from '../scripts/offlineCachePlugin.js';

// Runs the generated service worker against a fake browser: a cache holding the saved app page and a
// network whose behaviour each test chooses.
const run = (network, timeoutMs = 40) => {
  const source = buildServiceWorkerSource('osito-cupping-test', ['/app/index.html', '/app/assets/a.js'], '/app/').replace('const NAVIGATION_TIMEOUT_MS = 3000', `const NAVIGATION_TIMEOUT_MS = ${timeoutMs}`);
  const handlers = {}, saved = new Map([['/app/index.html', 'SAVED PAGE'], ['/app/assets/a.js', 'SAVED JS']]);
  const cache = { match: async key => saved.get(key), addAll: async () => {} };
  vm.runInNewContext(source, {
    self: { addEventListener: (name, fn) => { handlers[name] = fn; }, location: { origin: 'https://x.test' }, clients: { claim: async () => {} } },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    fetch: network, URL, Promise, setTimeout, Error
  });
  const request = (url, mode) => new Promise(resolve => {
    const parsed = new URL(url, 'https://x.test');
    const event = { request: { method: 'GET', url: parsed.href, mode }, respondWith: promise => resolve(promise) };
    handlers.fetch(event);
    setTimeout(() => resolve('not handled'), 500);
  });
  return { request };
};

test('a normal launch gets the fresh page from the network', async () => {
  const sw = run(async () => 'FRESH PAGE');
  assert.equal(await sw.request('/app/', 'navigate'), 'FRESH PAGE');
});

test('a launch on a network that never answers opens the saved app instead of staying blank', async () => {
  const sw = run(() => new Promise(() => {}));
  const started = Date.now();
  assert.equal(await sw.request('/app/', 'navigate'), 'SAVED PAGE');
  assert.ok(Date.now() - started < 400);
});

test('an offline launch opens the saved app, and saved files are served without the network', async () => {
  const sw = run(async () => { throw new TypeError('offline'); });
  assert.equal(await sw.request('/app/', 'navigate'), 'SAVED PAGE');
  assert.equal(await sw.request('/app/assets/a.js', 'no-cors'), 'SAVED JS');
});
