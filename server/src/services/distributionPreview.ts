import { Types, type ClientSession } from 'mongoose';
import { Advance } from '../models/Advance';
import { Distribution } from '../models/Distribution';
import { SharingPeriod } from '../models/SharingPeriod';
import { notFound } from '../utils/errors';
import { getPeriodSummary } from './sharing';

export interface PartnerDistributionPreview {
  partnerId: string;
  partnerName: string;
  percentageBasisPoints: number;
  sharePaise: number;
  advancePaise: number;
  distributedPaise: number;
  remainingPaise: number;
  overAdvancePaise: number;
}

export interface DistributionPreview {
  periodId: string;
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
  reservedPaise: number;
  partners: PartnerDistributionPreview[];
}

export async function getDistributionPreview(
  periodId: string,
  session?: ClientSession,
): Promise<DistributionPreview> {
  const periodQuery = SharingPeriod.findById(periodId);
  if (session) periodQuery.session(session);
  const period = await periodQuery.lean();
  if (!period) throw notFound('Sharing period not found');

  const options = session ? { session } : {};
  const [summary, advances, distributions] = await Promise.all([
    getPeriodSummary(periodId, session),
    Advance.find({ periodId: new Types.ObjectId(periodId), status: 'recorded' }).lean(options),
    Distribution.find({
      periodId: new Types.ObjectId(periodId),
      status: 'confirmed',
    }).lean(options),
  ]);

  const advanceMap = new Map<string, number>();
  for (const advance of advances) {
    const key = String(advance.partnerId);
    advanceMap.set(key, (advanceMap.get(key) ?? 0) + advance.amountPaise);
  }

  const distributionMap = new Map<string, number>();
  for (const distribution of distributions) {
    const key = String(distribution.partnerId);
    distributionMap.set(key, (distributionMap.get(key) ?? 0) + distribution.amountPaise);
  }

  let allocatedPaise = 0;
  const partners = period.shares.map((share, index) => {
    const partnerId = String(share.partnerId);
    const sharePaise =
      index === period.shares.length - 1
        ? summary.setAsidePaise - allocatedPaise
        : Math.round((summary.setAsidePaise * share.percentageBasisPoints) / 10_000);
    allocatedPaise += sharePaise;

    const advancePaise = advanceMap.get(partnerId) ?? 0;
    const distributedPaise = distributionMap.get(partnerId) ?? 0;
    const settledPaise = advancePaise + distributedPaise;

    return {
      partnerId,
      partnerName: share.fullName,
      percentageBasisPoints: share.percentageBasisPoints,
      sharePaise,
      advancePaise,
      distributedPaise,
      remainingPaise: Math.max(0, sharePaise - settledPaise),
      overAdvancePaise: Math.max(0, settledPaise - sharePaise),
    };
  });

  return {
    periodId,
    setAsidePaise: summary.setAsidePaise,
    advancePaise: summary.advancePaise,
    distributedPaise: summary.distributedPaise,
    reservedPaise: summary.reservedPaise,
    partners,
  };
}
