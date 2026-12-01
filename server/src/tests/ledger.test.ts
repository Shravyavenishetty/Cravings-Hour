import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyAdvanceToBalances,
  applyDistributionToBalances,
  applySetAsideToBalances,
  applyTransferToBalances,
  computeBalances,
  type BalanceMap,
} from '../services/cashBank';
import { summarizeTransactions } from '../services/transaction';

test('sales credit cash and UPI while expenses debit them', () => {
  const accounts = [
    { key: 'cash' as const, openingBalancePaise: 10_000 },
    { key: 'upi' as const, openingBalancePaise: 5_000 },
    { key: 'bank' as const, openingBalancePaise: 0 },
  ];

  const balances = computeBalances(
    accounts,
    [
      { type: 'sale', cashPaise: 3_000, upiPaise: 2_000, status: 'recorded' },
      { type: 'expense', cashPaise: 1_000, upiPaise: 500, status: 'recorded' },
      { type: 'sale', cashPaise: 9_000, upiPaise: 0, status: 'void' },
    ],
    [],
  );

  assert.deepEqual(balances, { cash: 12_000, upi: 0, bank: 6_500, sharing: 0, savings: 0, electricity: 0 });
});

test('transfers move funds and can be reversed', () => {
  const balances: BalanceMap = { cash: 10_000, upi: 0, bank: 0, sharing: 0, savings: 0, electricity: 0 };
  const transfer = {
    fromAccount: 'cash' as const,
    toAccount: 'bank' as const,
    amountPaise: 4_000,
    status: 'recorded' as const,
  };

  applyTransferToBalances(balances, transfer);
  assert.deepEqual(balances, { cash: 6_000, upi: 0, bank: 4_000, sharing: 0, savings: 0, electricity: 0 });

  applyTransferToBalances(balances, transfer, true);
  assert.deepEqual(balances, { cash: 10_000, upi: 0, bank: 0, sharing: 0, savings: 0, electricity: 0 });
});

test('savings and electricity buckets are funded from cash and can be withdrawn', () => {
  const balances: BalanceMap = {
    cash: 20_000,
    upi: 0,
    bank: 0,
    sharing: 0,
    savings: 0,
    electricity: 0,
  };

  applyTransferToBalances(balances, {
    fromAccount: 'cash',
    toAccount: 'savings',
    amountPaise: 5_000,
    status: 'recorded',
  });
  applyTransferToBalances(balances, {
    fromAccount: 'cash',
    toAccount: 'electricity',
    amountPaise: 3_000,
    status: 'recorded',
  });
  assert.deepEqual(balances, {
    cash: 12_000,
    upi: 0,
    bank: 0,
    sharing: 0,
    savings: 5_000,
    electricity: 3_000,
  });

  applyTransferToBalances(balances, {
    fromAccount: 'electricity',
    toAccount: 'bank',
    amountPaise: 3_000,
    status: 'recorded',
  });
  assert.deepEqual(balances, {
    cash: 12_000,
    upi: 0,
    bank: 3_000,
    sharing: 0,
    savings: 5_000,
    electricity: 0,
  });
});

test('transaction summary ignores void records', () => {
  const summary = summarizeTransactions([
    {
      type: 'sale',
      amountPaise: 5_000,
      cashPaise: 3_000,
      upiPaise: 2_000,
      status: 'recorded',
    },
    {
      type: 'purchase',
      amountPaise: 1_500,
      cashPaise: 1_500,
      upiPaise: 0,
      status: 'recorded',
    },
    {
      type: 'expense',
      amountPaise: 2_000,
      cashPaise: 0,
      upiPaise: 2_000,
      status: 'void',
    },
  ]);

  assert.equal(summary.salePaise, 5_000);
  assert.equal(summary.purchasePaise, 1_500);
  assert.equal(summary.expensePaise, 0);
  assert.equal(summary.cashInPaise, 3_000);
  assert.equal(summary.cashOutPaise, 1_500);
  assert.equal(summary.upiInPaise, 2_000);
  assert.equal(summary.upiOutPaise, 0);
  assert.equal(summary.netPaise, 3_500);
  assert.equal(summary.count, 2);
});

test('set-asides move money from cash into the sharing fund and can be reversed', () => {
  const balances: BalanceMap = { cash: 10_000, upi: 0, bank: 0, sharing: 0, savings: 0, electricity: 0 };
  const setAside = {
    sourceAccount: 'cash' as const,
    amountPaise: 4_000,
    status: 'recorded' as const,
  };

  applySetAsideToBalances(balances, setAside);
  assert.deepEqual(balances, { cash: 6_000, upi: 0, bank: 0, sharing: 4_000, savings: 0, electricity: 0 });

  applySetAsideToBalances(balances, setAside, true);
  assert.deepEqual(balances, { cash: 10_000, upi: 0, bank: 0, sharing: 0, savings: 0, electricity: 0 });
});

test('advances and confirmed distributions debit sharing while drafts do not', () => {
  const accounts = [
    { key: 'cash' as const, openingBalancePaise: 4_000 },
    { key: 'upi' as const, openingBalancePaise: 0 },
    { key: 'bank' as const, openingBalancePaise: 500 },
    { key: 'sharing' as const, openingBalancePaise: 8_000 },
  ];

  const balances = computeBalances(
    accounts,
    [],
    [],
    [{ sourceAccount: 'cash', amountPaise: 2_000, status: 'recorded' }],
    [{ amountPaise: 1_500, status: 'recorded' }],
    [
      { payoutAccount: 'bank', amountPaise: 2_000, status: 'draft' },
      { payoutAccount: 'upi', amountPaise: 2_500, status: 'confirmed' },
    ],
  );

  assert.deepEqual(balances, { cash: 2_000, upi: 0, bank: 3_000, sharing: 6_000, savings: 0, electricity: 0 });

  const distribution = {
    payoutAccount: 'bank' as const,
    amountPaise: 2_500,
    status: 'confirmed' as const,
  };
  applyDistributionToBalances(balances, distribution, true);
  applyAdvanceToBalances(balances, { amountPaise: 1_500, status: 'recorded' }, true);
  assert.deepEqual(balances, { cash: 2_000, upi: 0, bank: 500, sharing: 10_000, savings: 0, electricity: 0 });
});
