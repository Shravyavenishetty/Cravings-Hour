import mongoose, { Types } from 'mongoose';
import { CustomerOrder } from '../models/CustomerOrder';
import { Transaction, type ITransaction, type TransactionType } from '../models/Transaction';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange } from '../utils/dateRange';
import {
  applyTransactionToBalances,
  assertNonNegative,
  computeBalances,
  ensureAccounts,
  getLedger,
  toPaise,
  type LedgerActor,
} from './cashBank';

export interface TransactionInput {
  type: TransactionType;
  date: Date;
  amount: number;
  cashAmount: number;
  upiAmount: number;
  category?: string;
  supplier?: string;
  description?: string;
  items?: { name: string; quantity?: string; amount: number }[];
}

function mapTransactionItems(items?: { name: string; quantity?: string; amount: number }[]) {
  if (!items || items.length === 0) return undefined;
  return items.map((item) => ({
    name: item.name.trim(),
    quantity: item.quantity?.trim() || undefined,
    amountPaise: toPaise(item.amount ?? 0, `${item.name} amount`),
  }));
}

export interface TransactionSummary {
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  cashInPaise: number;
  cashOutPaise: number;
  upiInPaise: number;
  upiOutPaise: number;
  netPaise: number;
  count: number;
}

export interface DailySalesBucket {
  date: string;
  salePaise: number;
  cashPaise: number;
  upiPaise: number;
  count: number;
}

type SummaryTransaction = Pick<
  ITransaction,
  'type' | 'amountPaise' | 'cashPaise' | 'upiPaise' | 'status'
>;

function paiseValues(input: TransactionInput) {
  const amountPaise = toPaise(input.amount, 'Amount');
  const cashPaise = toPaise(input.cashAmount, 'Cash amount');
  const upiPaise = toPaise(input.upiAmount, 'UPI amount');

  if (cashPaise + upiPaise !== amountPaise) {
    throw badRequest('Cash and UPI amounts must add up to the total');
  }

  return { amountPaise, cashPaise, upiPaise };
}

export function summarizeTransactions(transactions: SummaryTransaction[]): TransactionSummary {
  const summary: TransactionSummary = {
    salePaise: 0,
    purchasePaise: 0,
    expensePaise: 0,
    cashInPaise: 0,
    cashOutPaise: 0,
    upiInPaise: 0,
    upiOutPaise: 0,
    netPaise: 0,
    count: 0,
  };

  for (const transaction of transactions) {
    if (transaction.status !== 'recorded') continue;

    summary.count += 1;
    if (transaction.type === 'sale') {
      summary.salePaise += transaction.amountPaise;
      summary.cashInPaise += transaction.cashPaise;
      summary.upiInPaise += transaction.upiPaise;
      summary.netPaise += transaction.amountPaise;
    } else {
      if (transaction.type === 'purchase') summary.purchasePaise += transaction.amountPaise;
      if (transaction.type === 'expense') summary.expensePaise += transaction.amountPaise;
      summary.cashOutPaise += transaction.cashPaise;
      summary.upiOutPaise += transaction.upiPaise;
      summary.netPaise -= transaction.amountPaise;
    }
  }

  return summary;
}

export async function createTransaction(
  input: TransactionInput,
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  const paise = paiseValues(input);
  const session = await mongoose.startSession();

  try {
    let result: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      await ensureAccounts(session);
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );

      applyTransactionToBalances(balances, {
        type: input.type,
        cashPaise: paise.cashPaise,
        upiPaise: paise.upiPaise,
        status: 'recorded',
      });
      assertNonNegative(balances);

      const [transaction] = await Transaction.create(
        [
          {
            type: input.type,
            date: input.date,
            ...paise,
            category: input.category,
            supplier: input.supplier,
            description: input.description,
            items: mapTransactionItems(input.items),
            status: 'recorded',
            createdBy: new Types.ObjectId(actor.id),
            createdByName: actor.name,
          },
        ],
        { session },
      );

      result = transaction.toObject() as unknown as Record<string, unknown>;
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

async function syncOrderFromTransaction(
  session: mongoose.ClientSession,
  transaction: ITransaction & { _id: Types.ObjectId },
): Promise<void> {
  const order = await CustomerOrder.findOne({ transactionId: transaction._id }).session(session);
  if (!order) return;

  const itemsTotalPaise = order.items.reduce((sum, item) => sum + item.lineTotalPaise, 0);

  order.date = transaction.date;
  order.itemsTotalPaise = itemsTotalPaise;
  order.roundOffPaise = transaction.amountPaise - itemsTotalPaise;
  order.totalPaise = transaction.amountPaise;
  order.cashPaise = transaction.cashPaise;
  order.upiPaise = transaction.upiPaise;
  await order.save({ session });
}

export async function updateTransaction(
  transactionId: string,
  input: TransactionInput,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const paise = paiseValues(input);
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const transaction = await Transaction.findById(transactionId).session(session);
      if (!transaction) throw notFound('Transaction not found');
      if (transaction.status === 'void') throw conflict('Void transactions cannot be edited');

      const before = transaction.toObject() as unknown as Record<string, unknown>;
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions.filter((item) => String(item._id) !== transactionId),
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );

      applyTransactionToBalances(balances, {
        type: input.type,
        cashPaise: paise.cashPaise,
        upiPaise: paise.upiPaise,
        status: 'recorded',
      });
      assertNonNegative(balances);

      transaction.type = input.type;
      transaction.date = input.date;
      transaction.amountPaise = paise.amountPaise;
      transaction.cashPaise = paise.cashPaise;
      transaction.upiPaise = paise.upiPaise;
      transaction.category = input.category;
      transaction.supplier = input.supplier;
      transaction.description = input.description;
      transaction.items = mapTransactionItems(input.items);
      await transaction.save({ session });

      if (input.type === 'sale') {
        await syncOrderFromTransaction(session, transaction);
      }

      result = { before, after: transaction.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function voidTransaction(
  transactionId: string,
  reason: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const transaction = await Transaction.findById(transactionId).session(session);
      if (!transaction) throw notFound('Transaction not found');
      if (transaction.status === 'void') throw conflict('Transaction is already void');

      const before = transaction.toObject() as unknown as Record<string, unknown>;
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );
      applyTransactionToBalances(balances, transaction, true);
      assertNonNegative(balances);

      transaction.status = 'void';
      transaction.voidedAt = new Date();
      transaction.voidReason = reason;
      transaction.voidedBy = new Types.ObjectId(actor.id);
      await transaction.save({ session });

      if (transaction.type === 'sale') {
        await CustomerOrder.updateOne(
          { transactionId: transaction._id, status: 'recorded' },
          {
            $set: {
              status: 'void',
              voidedAt: transaction.voidedAt,
              voidReason: reason,
              voidedBy: new Types.ObjectId(actor.id),
            },
          },
          { session },
        );
      }

      result = { before, after: transaction.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function listTransactions(query: {
  type?: TransactionType;
  from?: Date;
  to?: Date;
  status: 'recorded' | 'void' | 'all';
  limit: number;
  skip: number;
}) {
  const range = buildDateRange(query.from, query.to);
  const typeFilter = query.type ? { type: query.type } : {};
  const statusFilter =
    query.status === 'all' ? { status: { $in: ['recorded', 'void'] } } : { status: query.status };

  const [transactions, total, recorded] = await Promise.all([
    Transaction.find({ ...range, ...typeFilter, ...statusFilter })
      .sort({ date: -1, createdAt: -1 })
      .skip(query.skip)
      .limit(query.limit)
      .lean(),
    Transaction.countDocuments({ ...range, ...typeFilter, ...statusFilter }),
    Transaction.find({ ...range, ...typeFilter, status: 'recorded' }).lean(),
  ]);

  return {
    transactions,
    total,
    skip: query.skip,
    limit: query.limit,
    summary: summarizeTransactions(recorded),
  };
}

export async function getSummary(from?: Date, to?: Date): Promise<TransactionSummary> {
  const transactions = await Transaction.find({ ...buildDateRange(from, to), status: 'recorded' }).lean();
  return summarizeTransactions(transactions);
}

function isoDate(value: Date | string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export async function getDailySales(from?: Date, to?: Date): Promise<DailySalesBucket[]> {
  const transactions = await Transaction.find({
    ...buildDateRange(from, to),
    type: 'sale',
    status: 'recorded',
  })
    .sort({ date: -1, createdAt: -1 })
    .lean();

  const days = new Map<string, DailySalesBucket>();

  for (const transaction of transactions) {
    const date = isoDate(transaction.date);
    const bucket = days.get(date) ?? { date, salePaise: 0, cashPaise: 0, upiPaise: 0, count: 0 };
    bucket.salePaise += transaction.amountPaise;
    bucket.cashPaise += transaction.cashPaise;
    bucket.upiPaise += transaction.upiPaise;
    bucket.count += 1;
    days.set(date, bucket);
  }

  return [...days.values()].sort((left, right) => right.date.localeCompare(left.date));
}
