import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveOrderTotals } from '../services/orders';

test('order round-off is zero when payment matches items', () => {
  const totals = resolveOrderTotals(9_900, 9_900, 0);
  assert.equal(totals.totalPaise, 9_900);
  assert.equal(totals.roundOffPaise, 0);
});

test('order round-off is positive when the customer pays extra', () => {
  const totals = resolveOrderTotals(9_900, 10_000, 0);
  assert.equal(totals.totalPaise, 10_000);
  assert.equal(totals.roundOffPaise, 100);
});

test('order round-off can be negative for a discount', () => {
  const totals = resolveOrderTotals(9_900, 0, 9_800);
  assert.equal(totals.totalPaise, 9_800);
  assert.equal(totals.roundOffPaise, -100);
});

test('order payment cannot be zero', () => {
  assert.throws(() => resolveOrderTotals(9_900, 0, 0), /greater than zero/);
});
