import assert from 'node:assert/strict';
import test from 'node:test';
import { PERCENTAGE_SCALE } from '../utils/money';
import { validateOwnershipShares } from '../utils/ownership';
import { percentToBasisPoints } from '../utils/money';

const partnerIds = ['a', 'b', 'c', 'd'];

test('four equal shares total 100 percent', () => {
  assert.doesNotThrow(() =>
    validateOwnershipShares(
      partnerIds.map((partnerId) => ({
        partnerId,
        percentageBasisPoints: PERCENTAGE_SCALE / partnerIds.length,
      })),
    ),
  );
});

test('five equal shares total 100 percent', () => {
  const ids = [...partnerIds, 'e'];
  assert.doesNotThrow(() =>
    validateOwnershipShares(
      ids.map((partnerId) => ({
        partnerId,
        percentageBasisPoints: percentToBasisPoints(100 / ids.length),
      })),
    ),
  );
});

test('invalid totals are rejected', () => {
  assert.throws(
    () =>
      validateOwnershipShares([
        { partnerId: 'a', percentageBasisPoints: 2500 },
        { partnerId: 'b', percentageBasisPoints: 2500 },
      ]),
    /total 100%/,
  );
});

test('duplicate partners are rejected', () => {
  assert.throws(
    () =>
      validateOwnershipShares([
        { partnerId: 'a', percentageBasisPoints: 5000 },
        { partnerId: 'a', percentageBasisPoints: 5000 },
      ]),
    /more than once/,
  );
});
