import mongoose, { Types, type ClientSession } from 'mongoose';
import { DailyClosing, type IBalanceSnapshot } from '../models/DailyClosing';
import { SetAside } from '../models/SetAside';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange, endOfDay } from '../utils/dateRange';
import {
  getBalancesAsOf,
  toPaise,
  type BalanceMap,
  type LedgerActor,
} from './cashBank';

function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function snapshotFromBalances(balances: BalanceMap): IBalanceSnapshot {
  return {
    cashPaise: balances.cash,
    upiPaise: balances.upi,
    bankPaise: balances.bank,
    sharingPaise: balances.sharing,
  };
}

function varianceSnapshot(expected: IBalanceSnapshot, actual: IBalanceSnapshot): IBalanceSnapshot {
  return {
    cashPaise: actual.cashPaise - expected.cashPaise,
    upiPaise: actual.upiPaise - expected.upiPaise,
    bankPaise: actual.bankPaise - expected.bankPaise,
    sharingPaise: actual.sharingPaise - expected.sharingPaise,
  };
}

async function getExpectedSnapshot(date: Date, session?: ClientSession) {
  const day = startOfDay(date);
  const balances = await getBalancesAsOf(endOfDay(day), session);
  const [setAsides] = await Promise.all([
    SetAside.find({
      date: { $gte: day, $lte: endOfDay(day) },
      status: 'recorded',
    })
      .session(session ?? null)
      .lean(),
  ]);

  return {
    expected: snapshotFromBalances(balances),
    setAsidePaise: setAsides.reduce((sum, entry) => sum + entry.amountPaise, 0),
  };
}

export async function getClosingPreview(date: Date) {
  const day = startOfDay(date);
  return {
    date: day,
    ...(await getExpectedSnapshot(day)),
  };
}

export async function getClosingByDate(date: Date) {
  return DailyClosing.findOne({ date: startOfDay(date) }).lean();
}

export async function listClosings(query: {
  from?: Date;
  to?: Date;
  limit: number;
  skip: number;
}) {
  const filter = buildDateRange(query.from, query.to);
  const [closings, total] = await Promise.all([
    DailyClosing.find(filter).sort({ date: -1 }).skip(query.skip).limit(query.limit).lean(),
    DailyClosing.countDocuments(filter),
  ]);

  return { closings, total, skip: query.skip, limit: query.limit };
}

export interface SaveClosingInput {
  date: Date;
  actual: { cash: number; upi: number; bank: number; sharing: number };
  notes?: string;
}

export async function saveClosing(
  input: SaveClosingInput,
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  const day = startOfDay(input.date);
  const actual: IBalanceSnapshot = {
    cashPaise: toPaise(input.actual.cash, 'Cash balance'),
    upiPaise: toPaise(input.actual.upi, 'UPI balance'),
    bankPaise: toPaise(input.actual.bank, 'Bank balance'),
    sharingPaise: toPaise(input.actual.sharing, 'Sharing balance'),
  };

  const session = await mongoose.startSession();

  try {
    let result: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      const { expected, setAsidePaise } = await getExpectedSnapshot(day, session);
      const existing = await DailyClosing.findOne({ date: day }).session(session);
      if (existing?.status === 'confirmed') {
        throw conflict('This date is already confirmed and cannot be edited');
      }

      const variance = varianceSnapshot(expected, actual);
      const values = {
        date: day,
        expected,
        actual,
        variance,
        setAsidePaise,
        notes: input.notes,
        status: 'draft' as const,
        createdBy: new Types.ObjectId(actor.id),
      };

      const closing = existing
        ? await DailyClosing.findByIdAndUpdate(existing._id, values, {
            new: true,
            runValidators: true,
            session,
          })
        : (await DailyClosing.create([values], { session }))[0];

      if (!closing) throw badRequest('Unable to save closing');
      result = closing.toObject() as unknown as Record<string, unknown>;
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function confirmClosing(
  closingId: string,
  reason: string | undefined,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const closing = await DailyClosing.findById(closingId).session(session);
      if (!closing) throw notFound('Daily closing not found');
      if (closing.status === 'confirmed') throw conflict('Daily closing is already confirmed');

      const { expected, setAsidePaise } = await getExpectedSnapshot(closing.date, session);
      if (
        JSON.stringify(expected) !== JSON.stringify(closing.expected) ||
        setAsidePaise !== closing.setAsidePaise
      ) {
        throw conflict('Balances changed after saving; save the closing again before confirming');
      }

      const before = closing.toObject() as unknown as Record<string, unknown>;
      closing.status = 'confirmed';
      closing.reason = reason;
      closing.confirmedBy = new Types.ObjectId(actor.id);
      closing.confirmedAt = new Date();
      await closing.save({ session });

      result = { before, after: closing.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}
