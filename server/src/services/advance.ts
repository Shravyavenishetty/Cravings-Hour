import mongoose, { Types } from 'mongoose';
import { Advance } from '../models/Advance';
import { Partner } from '../models/Partner';
import { SharingPeriod } from '../models/SharingPeriod';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange } from '../utils/dateRange';
import {
  applyAdvanceToBalances,
  assertNonNegative,
  computeBalances,
  ensureAccounts,
  getLedger,
  toPaise,
  type LedgerActor,
} from './cashBank';
import { getDistributionPreview } from './distributionPreview';
import { resolveOpenPeriod } from './sharing';

export interface CreateAdvanceInput {
  periodId?: string;
  date: Date;
  partnerId: string;
  amount: number;
  note?: string;
}

export async function getAdvanceOverview(periodId?: string) {
  const period = periodId
    ? await SharingPeriod.findById(periodId).lean()
    : await SharingPeriod.findOne({ status: 'open' }).lean();

  if (!period) {
    return { period: null, preview: null, advances: [] };
  }

  const [preview, advances] = await Promise.all([
    getDistributionPreview(String(period._id)),
    Advance.find({ periodId: period._id, status: 'recorded' })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
  ]);

  return { period, preview, advances };
}

export async function createAdvance(
  input: CreateAdvanceInput,
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  if (!Types.ObjectId.isValid(input.partnerId)) throw badRequest('Invalid partner');
  const amountPaise = toPaise(input.amount, 'Amount');
  const session = await mongoose.startSession();

  try {
    let result: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      const period = await resolveOpenPeriod(input.periodId, session);
      const partner = await Partner.findById(input.partnerId).session(session).lean();
      if (!partner) throw notFound('Partner not found');

      const preview = await getDistributionPreview(String(period._id), session);
      const partnerPreview = preview.partners.find(
        (entry) => entry.partnerId === String(partner._id),
      );
      const overAdvancePaise = partnerPreview
        ? Math.max(0, amountPaise - partnerPreview.remainingPaise)
        : 0;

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

      applyAdvanceToBalances(balances, { amountPaise, status: 'recorded' });
      assertNonNegative(balances);

      const [advance] = await Advance.create(
        [
          {
            periodId: period._id,
            date: input.date,
            partnerId: partner._id,
            partnerName: partner.fullName,
            amountPaise,
            note: input.note,
            status: 'recorded',
            createdBy: new Types.ObjectId(actor.id),
            createdByName: actor.name,
          },
        ],
        { session },
      );

      const object = advance.toObject() as unknown as Record<string, unknown>;
      result = {
        ...object,
        overAdvancePaise,
        warning:
          overAdvancePaise > 0
            ? 'This advance exceeds the partner’s current share; it will reduce future distributions.'
            : undefined,
      };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function voidAdvance(
  advanceId: string,
  reason: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const advance = await Advance.findById(advanceId).session(session);
      if (!advance) throw notFound('Advance not found');
      if (advance.status === 'void') throw conflict('Advance is already void');

      const period = await SharingPeriod.findById(advance.periodId).session(session);
      if (period?.status === 'closed') throw conflict('Cannot change a closed sharing period');

      const before = advance.toObject() as unknown as Record<string, unknown>;
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );
      applyAdvanceToBalances(balances, advance, true);
      assertNonNegative(balances);

      advance.status = 'void';
      advance.voidedAt = new Date();
      advance.voidReason = reason;
      advance.voidedBy = new Types.ObjectId(actor.id);
      await advance.save({ session });

      result = { before, after: advance.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function listAdvances(query: {
  periodId?: string;
  from?: Date;
  to?: Date;
  status: 'recorded' | 'void' | 'all';
  limit: number;
  skip: number;
}) {
  const range = buildDateRange(query.from, query.to);
  const periodFilter = query.periodId ? { periodId: new Types.ObjectId(query.periodId) } : {};
  const statusFilter =
    query.status === 'all' ? { status: { $in: ['recorded', 'void'] } } : { status: query.status };
  const filter = { ...range, ...periodFilter, ...statusFilter };

  const [advances, total, recorded] = await Promise.all([
    Advance.find(filter).sort({ date: -1, createdAt: -1 }).skip(query.skip).limit(query.limit).lean(),
    Advance.countDocuments(filter),
    Advance.find({ ...range, ...periodFilter, status: 'recorded' }).lean(),
  ]);

  return {
    advances,
    total,
    skip: query.skip,
    limit: query.limit,
    totalPaise: recorded.reduce((sum, entry) => sum + entry.amountPaise, 0),
  };
}
