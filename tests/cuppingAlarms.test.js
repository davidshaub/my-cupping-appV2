import test from 'node:test';
import assert from 'node:assert/strict';
import { CRUST_BREAK_MS, dueChimes, msUntilNextChime } from '../src/lib/cuppingAlarms.js';

const READY = 18 * 60 * 1000;
const running = (over = {}) => ({ status: 'running', startedAt: 1000, accumulatedMs: 0, chimedCrust: false, chimedReady: false, ...over });

test('chimes are due at crust break and at ready time, once each', () => {
  assert.deepEqual(dueChimes(running(), READY, 1000 + CRUST_BREAK_MS - 1), { crust: false, ready: false });
  assert.deepEqual(dueChimes(running(), READY, 1000 + CRUST_BREAK_MS), { crust: true, ready: false });
  assert.deepEqual(dueChimes(running({ chimedCrust: true }), READY, 1000 + CRUST_BREAK_MS + 5000), { crust: false, ready: false });
  assert.deepEqual(dueChimes(running(), READY, 1000 + READY + 5000), { crust: true, ready: true }, 'both caught up after a long sleep');
});

test('time to the next chime counts paused time, and stops once nothing is left', () => {
  assert.equal(msUntilNextChime(running(), READY, 1000), CRUST_BREAK_MS);
  assert.equal(msUntilNextChime(running({ accumulatedMs: 60000 }), READY, 1000), CRUST_BREAK_MS - 60000);
  assert.equal(msUntilNextChime(running({ chimedCrust: true }), READY, 1000), READY);
  assert.equal(msUntilNextChime(running({ chimedCrust: true, chimedReady: true }), READY, 1000), null);
  assert.equal(msUntilNextChime(running({ status: 'paused' }), READY, 1000), null);
});
