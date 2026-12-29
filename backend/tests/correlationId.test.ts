import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCorrelationId } from '../src/middleware/correlationId.js';

test('CorrelationId: Accepts valid upstream IDs and replaces invalid/malicious headers', () => {
  assert.equal(resolveCorrelationId('corr_abc12345'), 'corr_abc12345');
  assert.match(resolveCorrelationId(undefined), /^corr_[0-9a-f-]+$/);
  assert.match(resolveCorrelationId('short'), /^corr_[0-9a-f-]+$/);
  assert.match(resolveCorrelationId('bad\r\nheader-injection'), /^corr_[0-9a-f-]+$/);
  assert.match(resolveCorrelationId('x'.repeat(100)), /^corr_[0-9a-f-]+$/);
});
