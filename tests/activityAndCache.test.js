import test from 'node:test';
import assert from 'node:assert/strict';
import { trackActivity, getActivityState, dismissActivityIssue, resetActivityForTests } from '../src/lib/activityStore.js';
import { createPanelCache } from '../src/lib/panelCache.js';

const memoryKv = () => { const map = new Map(); return { map, get: async k => map.get(k), set: async (k, v) => { map.set(k, v); }, del: async k => { map.delete(k); }, clear: async () => map.clear() }; };

test('activity pill state: counts work in flight, ignores silent work, clears when done', async () => {
  resetActivityForTests();
  let release; const gate = new Promise(resolve => { release = resolve; });
  const running = trackActivity('Saving', () => gate);
  assert.deepEqual(getActivityState().active.map(a => a.label), ['Saving']);
  await trackActivity('Quiet', async () => 1, { silent: true });
  assert.equal(getActivityState().active.length, 1);
  release(); await running;
  assert.equal(getActivityState().active.length, 0);
});

test('background failures raise an issue that clears on the next success; aborts and filtered errors do not', async () => {
  resetActivityForTests();
  const opts = { reportIssueAs: 'sync', issueMessage: 'Could not save', shouldReport: e => e.message !== 'conflict' };
  await assert.rejects(trackActivity('Saving', async () => { throw new Error('boom'); }, opts));
  assert.equal(getActivityState().issue.message, 'Could not save');
  await trackActivity('Saving', async () => 'ok', opts);
  assert.equal(getActivityState().issue, null, 'a later success clears the issue');
  await assert.rejects(trackActivity('Saving', async () => { throw new Error('conflict'); }, opts));
  assert.equal(getActivityState().issue, null);
  await assert.rejects(trackActivity('Saving', async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); }, opts));
  assert.equal(getActivityState().issue, null);
  await assert.rejects(trackActivity('Opening', async () => { throw new Error('shown by caller'); }));
  assert.equal(getActivityState().issue, null, 'foreground work shows its own errors');
  await assert.rejects(trackActivity('Saving', async () => { throw new Error('boom'); }, opts));
  dismissActivityIssue(); assert.equal(getActivityState().issue, null);
});

test('panel cache stores the list and reports, renames, keeps only the newest 30, and clears', async () => {
  const kv = memoryKv(), cache = createPanelCache(kv);
  assert.equal(await cache.getList(), null);
  await cache.setList([{ id: 'a' }]); assert.deepEqual(await cache.getList(), [{ id: 'a' }]);
  await cache.setPanel('a', { title: 'Old', coffees: [] });
  await cache.renamePanel('a', 'New'); assert.equal((await cache.getPanel('a')).title, 'New');
  for (let i = 0; i < 35; i++) await cache.setPanel('p' + i, { title: 'p' + i, coffees: [] });
  assert.equal(await cache.getPanel('p0'), null, 'oldest are dropped');
  assert.equal((await cache.getPanel('p34')).title, 'p34');
  assert.equal([...kv.map.keys()].filter(k => k.startsWith('panel:')).length, 30);
  await cache.clear(); assert.equal(await cache.getList(), null); assert.equal(await cache.getPanel('p34'), null);
});

test('a broken or missing browser database never throws', async () => {
  const broken = { get: async () => { throw new Error('quota'); }, set: async () => { throw new Error('quota'); }, del: async () => { throw new Error('x'); }, clear: async () => { throw new Error('x'); } };
  for (const cache of [createPanelCache(broken), createPanelCache(null)]) {
    assert.equal(await cache.getList(), null); assert.equal(await cache.getPanel('a'), null);
    await cache.setList([]); await cache.setPanel('a', {}); await cache.renamePanel('a', 'x'); await cache.clear();
  }
});
