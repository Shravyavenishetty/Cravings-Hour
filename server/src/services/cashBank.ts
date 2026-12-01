import mongoose, { Types, type ClientSession } from 'mongoose';
import { Account, type IAccount } from '../models/Account';
import { Advance, type IAdvance } from '../models/Advance';
import { Distribution, type IDistribution } from '../models/Distribution';
import { SetAside, type ISetAside } from '../models/SetAside';
import { Transaction, type ITransaction } from '../models/Transaction';
import {
  Transfer,
  type ITransfer,
  type AccountKey,
  type CashBankAccountKey,
  type TransferAccountKey,
} from '../models/Transfer';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange } from '../utils/dateRange';
import { formatPaise, rupeesToPaise } from '../utils/money';

export interface LedgerActor {
  id: string;
  name: string;
  email?: string;
}

export type BalanceMap = Record<AccountKey, number>;

type BalanceAccount = Pick<IAccount, 'key' | 'openingBalancePaise'>;
type BalanceTransaction = Pick<ITransaction, 'type' | 'cashPaise' | 'upiPaise' | 'status'>;
type BalanceTransfer = Pick<ITransfer, 'fromAccount' | 'toAccount' | 'amountPaise' | 'status'>;
type BalanceSetAside = Pick<ISetAside, 'sourceAccount' | 'amountPaise' | 'status'>;
type BalanceAdvance = Pick<IAdvance, 'amountPaise' | 'status'>;
type BalanceDistribution = Pick<IDistribution, 'payoutAccount' | 'amountPaise' | 'status'>;

export interface AccountBalance {
  key: AccountKey;
  name: string;
  type: AccountKey;
  openingBalancePaise: number;
  balancePaise: number;
}

export interface Movement {
  _id: string;
  kind: 'transaction' | 'transfer' | 'set-aside' | 'advance' | 'distribution';
  type: string;
  date: Date;
  amountPaise: number;
  summary: string;
  account: string;
  status: string;
  createdByName: string;
  createdAt: Date;
}

export const accountLabels: Record<AccountKey, string> = {
  cash: 'Stall cash',
  upi: 'Bank account (UPI)',
  bank: 'Bank account',
  sharing: 'Sharing fund',
  savings: 'Stall savings',
  electricity: 'Electricity savings',
};

const defaultAccounts = [
  { key: 'cash' as const, name: 'Stall Cash', type: 'cash' as const, openingBalancePaise: 0 },
  { key: 'bank' as const, name: 'Bank Account', type: 'bank' as const, openingBalancePaise: 0 },
  { key: 'sharing' as const, name: 'Sharing Fund', type: 'sharing' as const, openingBalancePaise: 0 },
  { key: 'savings' as const, name: 'Stall Savings', type: 'savings' as const, openingBalancePaise: 0 },
  {
    key: 'electricity' as const,
    name: 'Electricity Savings',
    type: 'electricity' as const,
    openingBalancePaise: 0,
  },
];

function normalizeAccountKey(key: AccountKey): AccountKey {
  return key === 'upi' ? 'bank' : key;
}

export function toPaise(value: number, label: string): number {
  try {
    return rupeesToPaise(value);
  } catch {
    throw badRequest(`${label} must be a valid amount`);
  }
}

export async function ensureAccounts(session?: ClientSession): Promise<void> {
  for (const account of defaultAccounts) {
    await Account.updateOne(
      { key: account.key },
      { $setOnInsert: account },
      { upsert: true, session },
    );
  }
}

export async function getLedger(session?: ClientSession, asOf?: Date) {
  const dateFilter = asOf ? { date: { $lte: asOf } } : {};

  const [accounts, transactions, transfers, setAsides, advances, distributions] =
    await Promise.all([
      Account.find({}).sort({ key: 1 }).session(session ?? null).lean(),
      Transaction.find(dateFilter).session(session ?? null).lean(),
      Transfer.find(dateFilter).session(session ?? null).lean(),
      SetAside.find(dateFilter).session(session ?? null).lean(),
      Advance.find(dateFilter).session(session ?? null).lean(),
      Distribution.find(dateFilter).session(session ?? null).lean(),
    ]);

  return { accounts, transactions, transfers, setAsides, advances, distributions };
}

export function computeBalances(
  accounts: BalanceAccount[],
  transactions: BalanceTransaction[],
  transfers: BalanceTransfer[],
  setAsides: BalanceSetAside[] = [],
  advances: BalanceAdvance[] = [],
  distributions: BalanceDistribution[] = [],
): BalanceMap {
  const balances: BalanceMap = {
    cash: 0,
    upi: 0,
    bank: 0,
    sharing: 0,
    savings: 0,
    electricity: 0,
  };

  for (const account of accounts) {
    balances[normalizeAccountKey(account.key)] += account.openingBalancePaise;
  }

  for (const transaction of transactions) {
    if (transaction.status === 'recorded') {
      applyTransactionToBalances(balances, transaction);
    }
  }

  for (const transfer of transfers) {
    if (transfer.status === 'recorded') {
      applyTransferToBalances(balances, transfer);
    }
  }

  for (const setAside of setAsides) {
    if (setAside.status === 'recorded') {
      applySetAsideToBalances(balances, setAside);
    }
  }

  for (const advance of advances) {
    if (advance.status === 'recorded') {
      applyAdvanceToBalances(balances, advance);
    }
  }

  for (const distribution of distributions) {
    if (distribution.status === 'confirmed') {
      applyDistributionToBalances(balances, distribution);
    }
  }

  return balances;
}

export function applyTransactionToBalances(
  balances: BalanceMap,
  transaction: BalanceTransaction,
  reverse = false,
): void {
  const direction = transaction.type === 'sale' ? 1 : -1;
  const factor = reverse ? -direction : direction;
  balances.cash += transaction.cashPaise * factor;
  balances.bank += transaction.upiPaise * factor;
}

export function applyTransferToBalances(
  balances: BalanceMap,
  transfer: BalanceTransfer,
  reverse = false,
): void {
  const factor = reverse ? -1 : 1;
  balances[normalizeAccountKey(transfer.fromAccount)] -= transfer.amountPaise * factor;
  balances[normalizeAccountKey(transfer.toAccount)] += transfer.amountPaise * factor;
}

export function applySetAsideToBalances(
  balances: BalanceMap,
  setAside: BalanceSetAside,
  reverse = false,
): void {
  const factor = reverse ? -1 : 1;
  balances[normalizeAccountKey(setAside.sourceAccount)] -= setAside.amountPaise * factor;
  balances.sharing += setAside.amountPaise * factor;
}

export function applyAdvanceToBalances(
  balances: BalanceMap,
  advance: BalanceAdvance,
  reverse = false,
): void {
  balances.sharing -= advance.amountPaise * (reverse ? -1 : 1);
}

export function applyDistributionToBalances(
  balances: BalanceMap,
  distribution: BalanceDistribution,
  reverse = false,
): void {
  const factor = reverse ? -1 : 1;
  balances.sharing -= distribution.amountPaise * factor;
  balances[normalizeAccountKey(distribution.payoutAccount)] += distribution.amountPaise * factor;
}

export function assertNonNegative(balances: BalanceMap): void {
  for (const key of Object.keys(accountLabels) as AccountKey[]) {
    if (balances[key] < 0) {
      throw badRequest(`Insufficient balance in ${accountLabels[key]}`);
    }
  }
}

export async function getBalancesAsOf(asOf: Date, session?: ClientSession): Promise<BalanceMap> {
  await ensureAccounts(session);
  const ledger = await getLedger(session, asOf);
  return computeBalances(
    ledger.accounts,
    ledger.transactions,
    ledger.transfers,
    ledger.setAsides,
    ledger.advances,
    ledger.distributions,
  );
}

export async function listAccounts(): Promise<AccountBalance[]> {
  await ensureAccounts();
  const ledger = await getLedger();
  const balances = computeBalances(
    ledger.accounts,
    ledger.transactions,
    ledger.transfers,
    ledger.setAsides,
    ledger.advances,
    ledger.distributions,
  );

  return ledger.accounts
    .filter((account) => account.key !== 'upi')
    .map((account) => ({
      key: account.key,
      name: account.key === 'bank' ? 'Bank Account (incl. UPI)' : account.name,
      type: account.type,
      openingBalancePaise:
        account.key === 'bank'
          ? account.openingBalancePaise +
            (ledger.accounts.find((a) => a.key === 'upi')?.openingBalancePaise ?? 0)
          : account.openingBalancePaise,
      balancePaise: balances[account.key],
    }));
}

export async function updateOpeningBalance(
  key: TransferAccountKey,
  amount: number,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const openingBalancePaise = rupeesToPaise(amount);
  if (openingBalancePaise < 0) {
    throw badRequest('Opening balance cannot be negative');
  }

  const session = await mongoose.startSession();
  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      await ensureAccounts(session);
      const account = await Account.findOne({ key }).session(session);
      if (!account) throw notFound('Account not found');

      const before = account.toObject() as unknown as Record<string, unknown>;
      account.openingBalancePaise = openingBalancePaise;
      await account.save({ session });

      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );
      assertNonNegative(balances);

      result = { before, after: account.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export interface CreateTransferInput {
  date: Date;
  from: CashBankAccountKey;
  to: CashBankAccountKey;
  amount: number;
  note?: string;
}

export async function createTransfer(
  input: CreateTransferInput,
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  const amountPaise = toPaise(input.amount, 'Amount');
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

      applyTransferToBalances(balances, {
        fromAccount: input.from,
        toAccount: input.to,
        amountPaise,
        status: 'recorded',
      });
      assertNonNegative(balances);

      const [transfer] = await Transfer.create(
        [
          {
            date: input.date,
            fromAccount: input.from,
            toAccount: input.to,
            amountPaise,
            note: input.note,
            status: 'recorded',
            createdBy: new Types.ObjectId(actor.id),
            createdByName: actor.name,
          },
        ],
        { session },
      );

      result = transfer.toObject() as unknown as Record<string, unknown>;
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function voidTransfer(
  transferId: string,
  reason: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const transfer = await Transfer.findById(transferId).session(session);
      if (!transfer) throw notFound('Transfer not found');
      if (transfer.status === 'void') throw conflict('Transfer is already void');

      const before = transfer.toObject() as unknown as Record<string, unknown>;
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );
      applyTransferToBalances(balances, transfer, true);
      assertNonNegative(balances);

      transfer.status = 'void';
      transfer.voidedAt = new Date();
      transfer.voidReason = reason;
      transfer.voidedBy = new Types.ObjectId(actor.id);
      await transfer.save({ session });

      result = { before, after: transfer.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function listMovements(query: {
  from?: Date;
  to?: Date;
  limit: number;
  skip: number;
}): Promise<{ movements: Movement[]; total: number; skip: number; limit: number }> {
  await ensureAccounts();

  const dateFilter = buildDateRange(query.from, query.to);

  const sorted = { date: -1, createdAt: -1 } as const;
  const page = () => ({ skip: query.skip, limit: query.limit });
  const [transactions, transfers, setAsides, advances, distributions, counts] = await Promise.all([
    Transaction.find(dateFilter).sort(sorted).skip(page().skip).limit(page().limit).lean(),
    Transfer.find(dateFilter).sort(sorted).skip(page().skip).limit(page().limit).lean(),
    SetAside.find(dateFilter).sort(sorted).skip(page().skip).limit(page().limit).lean(),
    Advance.find(dateFilter).sort(sorted).skip(page().skip).limit(page().limit).lean(),
    Distribution.find(dateFilter).sort(sorted).skip(page().skip).limit(page().limit).lean(),
    Promise.all([
      Transaction.countDocuments(dateFilter),
      Transfer.countDocuments(dateFilter),
      SetAside.countDocuments(dateFilter),
      Advance.countDocuments(dateFilter),
      Distribution.countDocuments(dateFilter),
    ]),
  ]);

  const movements: Movement[] = [
    ...transactions.map((transaction) => ({
      _id: String(transaction._id),
      kind: 'transaction' as const,
      type: transaction.type,
      date: transaction.date,
      amountPaise: transaction.amountPaise,
      summary:
        transaction.description ||
        transaction.category ||
        (transaction.supplier ? `Supplier: ${transaction.supplier}` : 'Transaction'),
      account: `Cash ${formatPaise(transaction.cashPaise)} · UPI ${formatPaise(transaction.upiPaise)}`,
      status: transaction.status,
      createdByName: transaction.createdByName,
      createdAt: transaction.createdAt,
    })),
    ...transfers.map((transfer) => ({
      _id: String(transfer._id),
      kind: 'transfer' as const,
      type: 'transfer',
      date: transfer.date,
      amountPaise: transfer.amountPaise,
      summary: `${accountLabels[transfer.fromAccount]} → ${accountLabels[transfer.toAccount]}${
        transfer.note ? ` · ${transfer.note}` : ''
      }`,
      account: 'Account transfer',
      status: transfer.status,
      createdByName: transfer.createdByName,
      createdAt: transfer.createdAt,
    })),
    ...setAsides.map((setAside) => ({
      _id: String(setAside._id),
      kind: 'set-aside' as const,
      type: 'set-aside',
      date: setAside.date,
      amountPaise: setAside.amountPaise,
      summary: setAside.note || 'Money set aside for partners',
      account: `${accountLabels[setAside.sourceAccount]} → Sharing fund`,
      status: setAside.status,
      createdByName: setAside.createdByName,
      createdAt: setAside.createdAt,
    })),
    ...advances.map((advance) => ({
      _id: String(advance._id),
      kind: 'advance' as const,
      type: 'advance',
      date: advance.date,
      amountPaise: advance.amountPaise,
      summary: `Advance to ${advance.partnerName}${advance.note ? ` · ${advance.note}` : ''}`,
      account: 'Sharing fund',
      status: advance.status,
      createdByName: advance.createdByName,
      createdAt: advance.createdAt,
    })),
    ...distributions.map((distribution) => ({
      _id: String(distribution._id),
      kind: 'distribution' as const,
      type: 'distribution',
      date: distribution.date,
      amountPaise: distribution.amountPaise,
      summary: `Distribution to ${distribution.partnerName}${distribution.note ? ` · ${distribution.note}` : ''}`,
      account: accountLabels[distribution.payoutAccount],
      status: distribution.status,
      createdByName: distribution.createdByName,
      createdAt: distribution.createdAt,
    })),
  ].sort((left, right) => {
    const dateDifference = new Date(right.date).getTime() - new Date(left.date).getTime();
    return dateDifference || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
  });

  return {
    movements: movements.slice(0, query.limit),
    total: counts.reduce((sum, count) => sum + count, 0),
    skip: query.skip,
    limit: query.limit,
  };
}
