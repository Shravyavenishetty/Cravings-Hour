import mongoose from 'mongoose';
import { Types } from 'mongoose';
import { OwnershipPeriod } from '../models/OwnershipPeriod';
import { Partner } from '../models/Partner';
import { badRequest } from '../utils/errors';
import { percentToBasisPoints } from '../utils/money';
import { validateOwnershipShares } from '../utils/ownership';

export interface OwnershipShareInput {
  partnerId: string;
  percentage: number;
}

export interface CreateOwnershipInput {
  effectiveDate: Date;
  reason: string;
  shares: OwnershipShareInput[];
  createdBy: string;
}

export async function createOwnershipPeriod(
  input: CreateOwnershipInput,
): Promise<Record<string, unknown>> {
  const shares = input.shares.map((share) => ({
    partnerId: share.partnerId,
    percentageBasisPoints: percentToBasisPoints(share.percentage),
  }));

  try {
    validateOwnershipShares(shares);
  } catch (error) {
    throw badRequest(error instanceof Error ? error.message : 'Invalid ownership percentages');
  }

  const partnerIds = shares.map((share) => new Types.ObjectId(share.partnerId));
  if (new Set(partnerIds.map((id) => id.toString())).size !== partnerIds.length) {
    throw badRequest('A partner cannot appear more than once in an ownership arrangement');
  }

  const session = await mongoose.startSession();

  try {
    let created: Record<string, unknown> | undefined;

    await session.withTransaction(async () => {
      const activeCount = await Partner.countDocuments({
        _id: { $in: partnerIds },
        status: 'active',
      }).session(session);

      if (activeCount !== partnerIds.length) {
        throw badRequest('Every partner in the arrangement must exist and be active');
      }

      const previous = await OwnershipPeriod.findOne({ status: 'active' }).session(session);

      if (previous && previous.effectiveDate.getTime() > input.effectiveDate.getTime()) {
        throw badRequest('Effective date cannot be earlier than the current arrangement');
      }

      if (previous) {
        previous.status = 'superseded';
        await previous.save({ session });
      }

      const [period] = await OwnershipPeriod.create(
        [
          {
            effectiveDate: input.effectiveDate,
            shares: shares.map((share) => ({
              partnerId: new Types.ObjectId(share.partnerId),
              percentageBasisPoints: share.percentageBasisPoints,
            })),
            status: 'active',
            reason: input.reason,
            createdBy: new Types.ObjectId(input.createdBy),
            previousPeriodId: previous?._id,
            activatedAt: new Date(),
          },
        ],
        { session },
      );

      created = period.toObject() as unknown as Record<string, unknown>;
    });

    return created!;
  } finally {
    await session.endSession();
  }
}

export async function getOwnershipOverview() {
  const [active, history] = await Promise.all([
    OwnershipPeriod.findOne({ status: 'active' })
      .populate('shares.partnerId', 'code fullName status')
      .populate('createdBy', 'name email')
      .lean(),
    OwnershipPeriod.find()
      .sort({ effectiveDate: -1, createdAt: -1 })
      .limit(100)
      .populate('shares.partnerId', 'code fullName status')
      .populate('createdBy', 'name email')
      .lean(),
  ]);

  return { active, history };
}
