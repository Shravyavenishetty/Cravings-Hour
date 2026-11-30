import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReport,
  resolveRange,
  type ReportTransaction,
} from '../services/report';

const date = new Date(2026, 10, 27, 12, 0, 0);

const transactions: ReportTransaction[] = [
  {
    _id: '1',
    date,
    type: 'sale',
    amountPaise: 1_000,
    cashPaise: 600,
    upiPaise: 400,
    category: 'Snacks',
    status: 'recorded',
    createdByName: 'Partner',
  },
  {
    _id: '2',
    date,
    type: 'purchase',
    amountPaise: 300,
    cashPaise: 300,
    upiPaise: 0,
    category: 'Snacks',
    status: 'recorded',
    createdByName: 'Partner',
  },
  {
    _id: '3',
    date,
    type: 'expense',
    amountPaise: 200,
    cashPaise: 0,
    upiPaise: 200,
    category: 'Power',
    status: 'recorded',
    createdByName: 'Partner',
  },
  {
    _id: '4',
    date,
    type: 'sale',
    amountPaise: 5_000,
    cashPaise: 5_000,
    upiPaise: 0,
    status: 'void',
    createdByName: 'Partner',
  },
];

test('reports aggregate recorded transactions and ignore void records', () => {
  const range = resolveRange({ view: 'daily', date });
  const report = buildReport(range, transactions);

  assert.equal(report.summary.salePaise, 1_000);
  assert.equal(report.summary.purchasePaise, 300);
  assert.equal(report.summary.expensePaise, 200);
  assert.equal(report.summary.netPaise, 500);
  assert.equal(report.summary.count, 3);

  assert.equal(report.profitLoss.grossProfitPaise, 700);
  assert.equal(report.profitLoss.netProfitPaise, 500);
  assert.equal(report.profitLoss.marginBasisPoints, 5_000);

  assert.equal(report.buckets.length, 1);
  assert.equal(report.buckets[0].netPaise, 500);
  assert.equal(report.categories.length, 2);
  assert.equal(report.paymentModes[0].netPaise, 300);
  assert.equal(report.paymentModes[1].netPaise, 200);
});

test('weekly ranges run from Monday to Sunday and monthly ranges use calendar months', () => {
  const weekly = resolveRange({ view: 'weekly', date });
  assert.equal(weekly.from.getDate(), 23);
  assert.equal(weekly.from.getMonth(), 10);
  assert.equal(weekly.to.getDate(), 29);
  assert.equal(weekly.to.getMonth(), 10);

  const monthly = resolveRange({ view: 'monthly', date });
  assert.equal(monthly.from.getDate(), 1);
  assert.equal(monthly.from.getMonth(), 10);
  assert.equal(monthly.to.getDate(), 30);
  assert.equal(monthly.to.getMonth(), 10);
});

test('custom reports require both dates in order', () => {
  assert.throws(() => resolveRange({ view: 'custom' }), /require from and to/i);
  assert.throws(
    () => resolveRange({ view: 'custom', from: new Date(2026, 10, 27), to: new Date(2026, 10, 26) }),
    /cannot be after/i,
  );
});
