import mongoose, { Types, type ClientSession } from 'mongoose';
import { Advance } from '../models/Advance';
import { Distribution } from '../models/Distribution';
import { OwnershipPeriod } from '../models/OwnershipPeriod';
import { Partner } from '../models/Partner';
import { SetAside, type ISetAside } from '../models/SetAside';
import { SharingPeriod } from '../models/SharingPeriod';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange } from '../utils/dateRange';
import {
  applySetAsideToBalances,
  assertNonNegative,
  computeBalances,
  ensureAccounts,
  getLedger,
  listAccounts,
  toPaise,
  type LedgerActor,
} from './cashBank';

export interface PeriodSummary {
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
  reservedPaise: number;
}

const emptySummary: PeriodSummary = {
  setAsidePaise: 0,
  advancePaise: 0,
  distributedPaise: 0,
  reservedPaise: 0,
};

export async function getOpenPeriod(session?: ClientSession) {
  const query = SharingPeriod.findOne({ status: 'open' });
  if (session) query.session(session);
  return query.lean();
}

export async function resolveOpenPeriod(periodId: string | undefined, session?: ClientSession) {
  const period = periodId
    ? await SharingPeriod.findById(periodId).session(session ?? null)
    : await getOpenPeriod(session);

  if (!period) {
    if (periodId) throw notFound('Sharing period not found');
    throw conflict('No sharing period is open');
  }
  if (period.status === 'closed') throw conflict('Cannot modify a closed sharing period');

  return period;
}

export async function getPeriodSummary(
  periodId: string,
  session?: ClientSession,
): Promise<PeriodSummary> {
  const filter = { periodId: new Types.ObjectId(periodId) };
  const options = session ? { session } : {};
  const [setAsides, advances, distributions] = await Promise.all([
    SetAside.find({ ...filter, status: 'recorded' }).lean(options),
    Advance.find({ ...filter, status: 'recorded' }).lean(options),
    Distribution.find({ ...filter, status: 'confirmed' }).lean(options),
  ]);

  const setAsidePaise = setAsides.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const advancePaise = advances.reduce((sum, entry) => sum + entry.amountPaise, 0);
  const distributedPaise = distributions.reduce((sum, entry) => sum + entry.amountPaise, 0);

  return {
    setAsidePaise,
    advancePaise,
    distributedPaise,
    reservedPaise: setAsidePaise - advancePaise - distributedPaise,
  };
}

export async function listPeriods() {
  const periods = await SharingPeriod.find({}).sort({ startDate: -1 }).lean();
  const summaries = await Promise.all(
    periods.map((period) => getPeriodSummary(String(period._id))),
  );

  return periods.map((period, index) => ({ ...period, summary: summaries[index] }));
}

export async function getSharingOverview() {
  const open = await getOpenPeriod();
  const summary = open ? await getPeriodSummary(String(open._id)) : emptySummary;
  const accounts = await listAccounts();
  const sharingAccount = accounts.find((account) => account.key === 'sharing');

  return {
    open,
    summary,
    sharingBalancePaise: sharingAccount?.balancePaise ?? 0,
  };
}

export async function createPeriod(
  input: { startDate: Date; endDate?: Date; reason?: string },
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  if (input.endDate && input.endDate < input.startDate) {
    throw badRequest('End date cannot be before the start date');
  }

  const session = await mongoose.startSession();

  try {
    let result: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      if (await getOpenPeriod(session)) {
        throw conflict('Close the current sharing period before opening a new one');
      }

      const ownership = await OwnershipPeriod.findOne({ status: 'active' }).session(session);
      if (!ownership) throw conflict('An active ownership arrangement is required');

      const partnerIds = ownership.shares.map((share) => share.partnerId);
      const partners = await Partner.find({ _id: { $in: partnerIds } })
        .select('fullName')
        .session(session)
        .lean();
      const names = new Map(partners.map((partner) => [String(partner._id), partner.fullName]));

      const shares = ownership.shares.map((share) => ({
        partnerId: share.partnerId,
        fullName: names.get(String(share.partnerId)) ?? 'Former partner',
        percentageBasisPoints: share.percentageBasisPoints,
      }));

      const [period] = await SharingPeriod.create(
        [
          {
            startDate: input.startDate,
            endDate: input.endDate,
            status: 'open',
            shares,
            createdBy: new Types.ObjectId(actor.id),
          },
        ],
        { session },
      );

      result = period.toObject() as unknown as Record<string, unknown>;
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function closePeriod(
  periodId: string,
  input: { endDate?: Date; reason: string },
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const period = await SharingPeriod.findById(periodId).session(session);
      if (!period) throw notFound('Sharing period not found');
      if (period.status === 'closed') throw conflict('Sharing period is already closed');

      const summary = await getPeriodSummary(periodId, session);
      if (summary.reservedPaise !== 0) {
        throw conflict('Distribute the full sharing fund before closing this period');
      }

      const before = period.toObject() as unknown as Record<string, unknown>;
      period.status = 'closed';
      period.endDate = input.endDate ?? new Date();
      period.closedAt = new Date();
      period.closedBy = new Types.ObjectId(actor.id);
      period.closeReason = input.reason;
      await period.save({ session });

      result = { before, after: period.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export interface CreateSetAsideInput {
  periodId?: string;
  date: Date;
  source: 'cash' | 'bank';
  amount: number;
  note?: string;
}

export async function createSetAside(
  input: CreateSetAsideInput,
  actor: LedgerActor,
): Promise<Record<string, unknown>> {
  const amountPaise = toPaise(input.amount, 'Amount');
  const session = await mongoose.startSession();

  try {
    let result: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      const period = input.periodId
        ? await SharingPeriod.findById(input.periodId).session(session)
        : await getOpenPeriod(session);

      if (!period) throw conflict('No sharing period is open');
      if (period.status === 'closed') throw conflict('Cannot add a set-aside to a closed period');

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

      applySetAsideToBalances(balances, {
        sourceAccount: input.source,
        amountPaise,
        status: 'recorded',
      });
      assertNonNegative(balances);

      const [setAside] = await SetAside.create(
        [
          {
            periodId: period._id,
            date: input.date,
            sourceAccount: input.source,
            amountPaise,
            note: input.note,
            status: 'recorded',
            createdBy: new Types.ObjectId(actor.id),
            createdByName: actor.name,
          },
        ],
        { session },
      );

      result = setAside.toObject() as unknown as Record<string, unknown>;
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function voidSetAside(
  setAsideId: string,
  reason: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const setAside = await SetAside.findById(setAsideId).session(session);
      if (!setAside) throw notFound('Set-aside entry not found');
      if (setAside.status === 'void') throw conflict('Set-aside entry is already void');

      const period = await SharingPeriod.findById(setAside.periodId).session(session);
      if (period?.status === 'closed') throw conflict('Cannot change a closed sharing period');

      const before = setAside.toObject() as unknown as Record<string, unknown>;
      const ledger = await getLedger(session);
      const balances = computeBalances(
        ledger.accounts,
        ledger.transactions,
        ledger.transfers,
        ledger.setAsides,
        ledger.advances,
        ledger.distributions,
      );
      applySetAsideToBalances(balances, setAside, true);
      assertNonNegative(balances);

      setAside.status = 'void';
      setAside.voidedAt = new Date();
      setAside.voidReason = reason;
      setAside.voidedBy = new Types.ObjectId(actor.id);
      await setAside.save({ session });

      result = { before, after: setAside.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function listSetAsides(query: {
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
  const [setAsides, total, recorded] = await Promise.all([
    SetAside.find(filter).sort({ date: -1, createdAt: -1 }).skip(query.skip).limit(query.limit).lean(),
    SetAside.countDocuments(filter),
    SetAside.find({ ...range, ...periodFilter, status: 'recorded' }).lean(),
  ]);

  return {
    setAsides: setAsides as unknown as ISetAside[],
    total,
    skip: query.skip,
    limit: query.limit,
    totalPaise: recorded.reduce((sum, entry) => sum + entry.amountPaise, 0),
  };
}
