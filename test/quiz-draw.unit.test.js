// LMS-6 T11: unit tests for server/quiz-draw.js with a seeded RNG (no real randomness).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawCountError, drawIds, pickQuestions } from '../server/quiz-draw.js';

// mulberry32, fixed seed -> deterministic randomInt(min, max) in [min, max)
function seeded(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (min, max) => min + Math.floor(next() * (max - min));
}
const pool = n => Array.from({ length: n }, (_, i) => i + 1);

test('drawCountError: valid values', () => {
  assert.equal(drawCountError(0, 10), null);
  assert.equal(drawCountError(1, 10), null);
  assert.equal(drawCountError(10, 10), null);
  assert.equal(drawCountError(0, 0), null);
});

test('drawCountError: exact message and invalid values', () => {
  assert.equal(drawCountError(11, 10), 'Questions per attempt must be between 1 and 10 (or 0 for all)');
  for (const v of [-1, 2.5, '5', null, undefined, true, NaN, Infinity, [], {}]) {
    assert.equal(drawCountError(v, 10), 'Questions per attempt must be between 1 and 10 (or 0 for all)', String(v));
  }
  assert.equal(drawCountError(1, 0), 'Questions per attempt must be between 1 and 0 (or 0 for all)');
});

test('drawIds: draws k distinct ids from the pool, input untouched', () => {
  const ids = pool(10), copy = ids.slice();
  const out = drawIds(ids, 5, 1, seeded(1));
  assert.equal(out.length, 5);
  assert.equal(new Set(out).size, 5);
  assert.ok(out.every(id => ids.includes(id)));
  assert.deepEqual(ids, copy);
});

test('drawIds: shuffle 0 returns quiz order, shuffle 1 keeps draw order', () => {
  const ids = pool(10);
  const sorted = drawIds(ids, 5, 0, seeded(7));
  assert.deepEqual(sorted, sorted.slice().sort((a, b) => a - b));
  // same seed, same draw: the shuffled result is a permutation of the sorted one
  const shuffled = drawIds(ids, 5, 1, seeded(7));
  assert.deepEqual(shuffled.slice().sort((a, b) => a - b), sorted);
  // some seed in a fixed range yields an unsorted draw order
  assert.ok([1, 2, 3, 4, 5].some(s => { const o = drawIds(ids, 5, 1, seeded(s)); return o.join() !== o.slice().sort((a, b) => a - b).join(); }));
});

test('drawIds: edge cases (draw = pool, draw > pool, pool of 1, empty pool)', () => {
  assert.deepEqual(drawIds(pool(4), 4, 0, seeded(3)), [1, 2, 3, 4]);          // draw = pool size, quiz order
  assert.deepEqual(drawIds(pool(4), 9, 0, seeded(3)), [1, 2, 3, 4]);          // draw > pool: all, no error
  assert.equal(drawIds(pool(4), 9, 1, seeded(3)).length, 4);
  assert.deepEqual(drawIds([42], 1, 1, seeded(3)), [42]);                      // pool of 1
  assert.deepEqual(drawIds([], 3, 1, seeded(3)), []);                          // empty pool
});

test('drawIds: default RNG (crypto.randomInt) returns distinct ids', () => {
  const out = drawIds(pool(10), 5, 1);
  assert.equal(new Set(out).size, 5);
});

test('drawIds: uniform over 10 choose 5 on a fixed seed (within 6 sigma)', () => {
  // fixed seed -> fully deterministic, so this can never flake; the tolerance documents the check.
  const rnd = seeded(20261222), trials = 100000, n = 10, k = 5;
  const inclusion = new Array(n + 1).fill(0);          // each id is drawn with p = k/n = 0.5
  const firstSlot = new Array(n + 1).fill(0);          // shuffle=1: slot 0 is uniform, p = 1/n
  for (let t = 0; t < trials; t++) {
    const out = drawIds(pool(n), k, 1, rnd);
    out.forEach(id => inclusion[id]++);
    firstSlot[out[0]]++;
  }
  const tol = (p) => 6 * Math.sqrt(trials * p * (1 - p));
  for (let id = 1; id <= n; id++) {
    assert.ok(Math.abs(inclusion[id] - trials * 0.5) < tol(0.5), `inclusion ${id}: ${inclusion[id]}`);
    assert.ok(Math.abs(firstSlot[id] - trials / n) < tol(1 / n), `slot0 ${id}: ${firstSlot[id]}`);
  }
});

test('drawIds: every 2-of-4 subset is equally likely (fixed seed, 6 sigma)', () => {
  const rnd = seeded(99), trials = 60000, counts = {};
  for (let t = 0; t < trials; t++) {
    const key = drawIds(pool(4), 2, 0, rnd).join();
    counts[key] = (counts[key] || 0) + 1;
  }
  assert.equal(Object.keys(counts).length, 6);
  const p = 1 / 6, tol = 6 * Math.sqrt(trials * p * (1 - p));
  for (const [key, c] of Object.entries(counts)) assert.ok(Math.abs(c - trials * p) < tol, `${key}: ${c}`);
});

test('pickQuestions: stored order, skips deleted ids', () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 5 }];
  assert.deepEqual(pickQuestions(rows, [5, 2, 4, 1]).map(r => r.id), [5, 2, 1]);
  assert.deepEqual(pickQuestions(rows, []), []);
  assert.deepEqual(pickQuestions([], [1, 2]), []);
});
