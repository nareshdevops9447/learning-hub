// Deliberate red build for LMS-1 AC3 (Sprint 1 retro action #1). Branch ci-failure-check only. Never merge.
import { test } from 'node:test';
import assert from 'node:assert/strict';

test('deliberate CI failure check', () => {
  assert.equal(1, 2);
});
