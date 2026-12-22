// LMS-6: pure helpers for drawing N random questions per quiz attempt. No db, no routes.
import crypto from 'node:crypto';

// null when `value` is a valid "questions per attempt" for a pool of `poolSize`, else the 400 message.
// No coercion: "5", 2.5, null and true are all errors. 0 means "all questions".
export function drawCountError(value, poolSize) {
  if (Number.isInteger(value) && value >= 0 && value <= poolSize) return null;
  return `Questions per attempt must be between 1 and ${poolSize} (or 0 for all)`;
}

// Draw min(drawCount, n) ids without replacement (partial Fisher-Yates, uniform).
// shuffle falsy: the drawn ids are returned in quiz order; truthy: in draw order.
// randomInt(min, max) returns an integer in [min, max), like crypto.randomInt.
export function drawIds(orderedIds, drawCount, shuffle, randomInt = crypto.randomInt) {
  const a = orderedIds.slice();
  const k = Math.min(drawCount, a.length);
  for (let i = 0; i < k; i++) {
    const j = randomInt(i, a.length);
    [a[i], a[j]] = [a[j], a[i]];
  }
  const drawn = a.slice(0, k);
  if (shuffle) return drawn;
  const pos = new Map(orderedIds.map((id, i) => [id, i]));
  return drawn.sort((x, y) => pos.get(x) - pos.get(y));
}

// Rows in `storedIds` order; ids whose question was deleted after the draw are skipped.
export function pickQuestions(rows, storedIds) {
  const byId = new Map(rows.map(r => [r.id, r]));
  return storedIds.filter(id => byId.has(id)).map(id => byId.get(id));
}
