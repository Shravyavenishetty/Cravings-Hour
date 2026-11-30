import mongoose, { Types } from 'mongoose';
import { Distribution } from '../models/Distribution';
import { Partner } from '../models/Partner';
import { SharingPeriod } from '../models/SharingPeriod';
import type { TransferAccountKey } from '../models/Transfer';
import { badRequest, conflict, notFound } from '../utils/errors';
import { buildDateRange } from '../utils/dateRange';
import {
  applyDistributionToBalances,
  assertNonNegative,
  computeBalances,
  ensureAccounts,
  getLedger,
  toPaise,
  type LedgerActor,
} from './cashBank';
import { getDistributionPreview } from './distributionPreview';
import { resolveOpenPeriod } from './sharing';

export interface CreateDistributionInput {
  periodId?: string;
  date: Date;
  partnerId: string;
  amount: number;
  payoutAccount: TransferAccountKey;
  note?: string;
}

export async function getDistributionOverview(periodId?: string) {
  const period = periodId
    ? await SharingPeriod.findById(periodId).lean()
    : await SharingPeriod.findOne({ status: 'open' }).lean();

  if (!period) {
    return { period: null, preview: null, distributions: [] };
  }

  const [preview, distributions] = await Promise.all([
    getDistributionPreview(String(period._id)),
    Distribution.find({ periodId: period._id })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
  ]);

  return { period, preview, distributions };
}

export async function createDistribution(
  input: CreateDistributionInput,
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
      if (!partnerPreview) {
        throw badRequest('Partner is not part of this sharing period');
      }

      const pending = await Distribution.find({
        periodId: period._id,
        partnerId: partner._id,
        status: 'draft',
      })
        .session(session)
        .lean();
      const pendingPaise = pending.reduce((sum, entry) => sum + entry.amountPaise, 0);
      const remainingPaise = Math.max(0, partnerPreview.remainingPaise - pendingPaise);
      if (amountPaise > remainingPaise) {
        throw badRequest('Amount exceeds the partner’s remaining share');
      }

      const [distribution] = await Distribution.create(
        [
          {
            periodId: period._id,
            date: input.date,
            partnerId: partner._id,
            partnerName: partner.fullName,
            amountPaise,
            payoutAccount: input.payoutAccount,
            note: input.note,
            status: 'draft',
            createdBy: new Types.ObjectId(actor.id),
            createdByName: actor.name,
          },
        ],
        { session },
      );

      result = {
        ...(distribution.toObject() as unknown as Record<string, unknown>),
        remainingAfterPaise: remainingPaise - amountPaise,
      };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function confirmDistribution(
  distributionId: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const distribution = await Distribution.findById(distributionId).session(session);
      if (!distribution) throw notFound('Distribution not found');
      if (distribution.status !== 'draft') throw conflict('Only draft distributions can be confirmed');

      const period = await SharingPeriod.findById(distribution.periodId).session(session);
      if (!period) throw notFound('Sharing period not found');
      if (period.status === 'closed') throw conflict('Cannot change a closed sharing period');

      const preview = await getDistributionPreview(String(period._id), session);
      const partnerPreview = preview.partners.find(
        (entry) => entry.partnerId === String(distribution.partnerId),
      );
      if (!partnerPreview || distribution.amountPaise > partnerPreview.remainingPaise) {
        throw badRequest('Amount exceeds the partner’s remaining share');
      }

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
      applyDistributionToBalances(balances, distribution);
      assertNonNegative(balances);

      const before = distribution.toObject() as unknown as Record<string, unknown>;
      distribution.status = 'confirmed';
      distribution.confirmedAt = new Date();
      distribution.confirmedBy = new Types.ObjectId(actor.id);
      await distribution.save({ session });

      result = { before, after: distribution.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function voidDistribution(
  distributionId: string,
  reason: string,
  actor: LedgerActor,
): Promise<{ before: Record<string, unknown>; after: Record<string, unknown> }> {
  const session = await mongoose.startSession();

  try {
    let result: { before: Record<string, unknown>; after: Record<string, unknown> } | undefined;

    await session.withTransaction(async () => {
      const distribution = await Distribution.findById(distributionId).session(session);
      if (!distribution) throw notFound('Distribution not found');
      if (distribution.status === 'void') throw conflict('Distribution is already void');

      const period = await SharingPeriod.findById(distribution.periodId).session(session);
      if (period?.status === 'closed') throw conflict('Cannot change a closed sharing period');

      const before = distribution.toObject() as unknown as Record<string, unknown>;
      if (distribution.status === 'confirmed') {
        const ledger = await getLedger(session);
        const balances = computeBalances(
          ledger.accounts,
          ledger.transactions,
          ledger.transfers,
          ledger.setAsides,
          ledger.advances,
          ledger.distributions,
        );
        applyDistributionToBalances(balances, distribution, true);
        assertNonNegative(balances);
      }

      distribution.status = 'void';
      distribution.voidedAt = new Date();
      distribution.voidReason = reason;
      distribution.voidedBy = new Types.ObjectId(actor.id);
      await distribution.save({ session });

      result = { before, after: distribution.toObject() as unknown as Record<string, unknown> };
    });

    return result!;
  } finally {
    await session.endSession();
  }
}

export async function listDistributions(query: {
  periodId?: string;
  from?: Date;
  to?: Date;
  status: 'draft' | 'confirmed' | 'void' | 'all';
  limit: number;
  skip: number;
}) {
  const range = buildDateRange(query.from, query.to);
  const periodFilter = query.periodId ? { periodId: new Types.ObjectId(query.periodId) } : {};
  const statusFilter =
    query.status === 'all'
      ? { status: { $in: ['draft', 'confirmed', 'void'] } }
      : { status: query.status };
  const filter = { ...range, ...periodFilter, ...statusFilter };

  const [distributions, total, confirmed] = await Promise.all([
    Distribution.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .skip(query.skip)
      .limit(query.limit)
      .lean(),
    Distribution.countDocuments(filter),
    Distribution.find({ ...range, ...periodFilter, status: 'confirmed' }).lean(),
  ]);

  return {
    distributions,
    total,
    skip: query.skip,
    limit: query.limit,
    totalPaise: confirmed.reduce((sum, entry) => sum + entry.amountPaise, 0),
  };
}
