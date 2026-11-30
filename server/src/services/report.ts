import { Types } from 'mongoose';
import { Advance } from '../models/Advance';
import { DailyClosing } from '../models/DailyClosing';
import { Distribution } from '../models/Distribution';
import { Partner } from '../models/Partner';
import { SetAside } from '../models/SetAside';
import { SharingPeriod } from '../models/SharingPeriod';
import { Transaction, type TransactionType } from '../models/Transaction';
import { badRequest, notFound } from '../utils/errors';
import { summarizeTransactions, type TransactionSummary } from './transaction';

export type ReportView = 'daily' | 'weekly' | 'monthly' | 'custom';

export interface ReportQuery {
  view: ReportView;
  date?: Date;
  from?: Date;
  to?: Date;
}

export interface ReportRange {
  view: ReportView;
  from: Date;
  to: Date;
  label: string;
}

export interface ReportTransaction {
  _id: string;
  date: Date | string;
  type: TransactionType;
  amountPaise: number;
  cashPaise: number;
  upiPaise: number;
  category?: string;
  supplier?: string;
  description?: string;
  status: 'recorded' | 'void';
  createdByName: string;
}

export interface ProfitLossSummary {
  salesPaise: number;
  purchasesPaise: number;
  expensesPaise: number;
  grossProfitPaise: number;
  netProfitPaise: number;
  marginBasisPoints: number;
}

export interface ReportBucket {
  key: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
  count: number;
}

export interface CategoryBreakdown {
  key: string;
  label: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
  count: number;
}

export interface PaymentModeBreakdown {
  key: 'cash' | 'upi';
  inPaise: number;
  outPaise: number;
  netPaise: number;
}

export interface SharingReportSummary {
  setAsidePaise: number;
  advancePaise: number;
  distributedPaise: number;
}

export interface ReportData {
  range: ReportRange;
  summary: TransactionSummary;
  profitLoss: ProfitLossSummary;
  buckets: ReportBucket[];
  categories: CategoryBreakdown[];
  paymentModes: PaymentModeBreakdown[];
  closings: { total: number; confirmed: number; draft: number };
  sharing: SharingReportSummary;
  transactions: ReportTransaction[];
}

export interface PartnerStatementEntry {
  date: Date;
  type: 'allocation' | 'advance' | 'distribution';
  description: string;
  amountPaise: number;
  status: 'recorded' | 'confirmed';
}

export interface PartnerStatement {
  partner: { id: string; fullName: string };
  range: ReportRange;
  summary: {
    allocatedPaise: number;
    advancePaise: number;
    distributedPaise: number;
    remainingPaise: number;
    overAdvancePaise: number;
  };
  entries: PartnerStatementEntry[];
}

function startOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function endOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

function isoDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function monthKey(value: Date): string {
  return isoDate(value).slice(0, 7);
}

function startOfWeek(value: Date): Date {
  const date = startOfDay(value);
  const daysFromMonday = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - daysFromMonday);
  return date;
}

function endOfWeek(value: Date): Date {
  const date = startOfWeek(value);
  date.setDate(date.getDate() + 6);
  return endOfDay(date);
}

export function resolveRange(query: ReportQuery): ReportRange {
  const selected = query.date ?? new Date();

  if (query.view === 'custom') {
    if (!query.from || !query.to) throw badRequest('Custom reports require from and to dates');
    if (query.from > query.to) throw badRequest('From date cannot be after to date');
    const from = startOfDay(query.from);
    const to = endOfDay(query.to);
    return { view: 'custom', from, to, label: `${isoDate(from)} — ${isoDate(to)}` };
  }

  if (query.view === 'weekly') {
    const from = startOfWeek(selected);
    const to = endOfWeek(selected);
    return { view: 'weekly', from, to, label: `${isoDate(from)} — ${isoDate(to)}` };
  }

  if (query.view === 'monthly') {
    const from = new Date(selected.getFullYear(), selected.getMonth(), 1);
    const to = endOfDay(new Date(selected.getFullYear(), selected.getMonth() + 1, 0));
    return { view: 'monthly', from, to, label: monthKey(from) };
  }

  const from = startOfDay(selected);
  const to = endOfDay(selected);
  return { view: 'daily', from, to, label: isoDate(from) };
}

function bucketKey(date: Date | string, view: ReportView): string {
  const value = new Date(date);
  return view === 'monthly' ? monthKey(value) : isoDate(value);
}

function categoryLabel(key: string): string {
  if (key === 'sale') return 'Sales';
  if (key === 'purchase') return 'Purchases';
  if (key === 'expense') return 'Expenses';
  return key;
}

export function buildProfitLoss(summary: TransactionSummary): ProfitLossSummary {
  return {
    salesPaise: summary.salePaise,
    purchasesPaise: summary.purchasePaise,
    expensesPaise: summary.expensePaise,
    grossProfitPaise: summary.salePaise - summary.purchasePaise,
    netProfitPaise: summary.netPaise,
    marginBasisPoints:
      summary.salePaise > 0 ? Math.round((summary.netPaise * 10_000) / summary.salePaise) : 0,
  };
}

export function buildReport(
  range: ReportRange,
  transactions: ReportTransaction[],
  closings: { status: string }[] = [],
  sharing: SharingReportSummary = { setAsidePaise: 0, advancePaise: 0, distributedPaise: 0 },
): ReportData {
  const recorded = transactions.filter((transaction) => transaction.status === 'recorded');
  const summary = summarizeTransactions(recorded);
  const buckets = new Map<string, ReportBucket>();
  const categories = new Map<string, CategoryBreakdown>();
  const paymentModes: PaymentModeBreakdown[] = [
    { key: 'cash', inPaise: 0, outPaise: 0, netPaise: 0 },
    { key: 'upi', inPaise: 0, outPaise: 0, netPaise: 0 },
  ];

  for (const transaction of recorded) {
    const key = bucketKey(transaction.date, range.view);
    const bucket =
      buckets.get(key) ??
      {
        key,
        salePaise: 0,
        purchasePaise: 0,
        expensePaise: 0,
        netPaise: 0,
        count: 0,
      };

    if (transaction.type === 'sale') bucket.salePaise += transaction.amountPaise;
    if (transaction.type === 'purchase') bucket.purchasePaise += transaction.amountPaise;
    if (transaction.type === 'expense') bucket.expensePaise += transaction.amountPaise;
    bucket.netPaise += transaction.type === 'sale' ? transaction.amountPaise : -transaction.amountPaise;
    bucket.count += 1;
    buckets.set(key, bucket);

    const categoryKey = transaction.category?.trim() || transaction.type;
    const category =
      categories.get(categoryKey) ??
      {
        key: categoryKey,
        label: categoryLabel(categoryKey),
        salePaise: 0,
        purchasePaise: 0,
        expensePaise: 0,
        netPaise: 0,
        count: 0,
      };

    if (transaction.type === 'sale') category.salePaise += transaction.amountPaise;
    if (transaction.type === 'purchase') category.purchasePaise += transaction.amountPaise;
    if (transaction.type === 'expense') category.expensePaise += transaction.amountPaise;
    category.netPaise +=
      transaction.type === 'sale' ? transaction.amountPaise : -transaction.amountPaise;
    category.count += 1;
    categories.set(categoryKey, category);

    const cash = paymentModes[0];
    const upi = paymentModes[1];
    cash.inPaise += transaction.type === 'sale' ? transaction.cashPaise : 0;
    cash.outPaise += transaction.type === 'sale' ? 0 : transaction.cashPaise;
    upi.inPaise += transaction.type === 'sale' ? transaction.upiPaise : 0;
    upi.outPaise += transaction.type === 'sale' ? 0 : transaction.upiPaise;
  }

  for (const mode of paymentModes) {
    mode.netPaise = mode.inPaise - mode.outPaise;
  }

  return {
    range,
    summary,
    profitLoss: buildProfitLoss(summary),
    buckets: [...buckets.values()].sort((left, right) => left.key.localeCompare(right.key)),
    categories: [...categories.values()].sort((left, right) => right.netPaise - left.netPaise),
    paymentModes,
    closings: {
      total: closings.length,
      confirmed: closings.filter((closing) => closing.status === 'confirmed').length,
      draft: closings.filter((closing) => closing.status === 'draft').length,
    },
    sharing,
    transactions,
  };
}

export async function getReport(query: ReportQuery): Promise<ReportData> {
  const range = resolveRange(query);
  const dateFilter = { date: { $gte: range.from, $lte: range.to } };

  const [transactions, closings, setAsides, advances, distributions] = await Promise.all([
    Transaction.find({ ...dateFilter, status: 'recorded' })
      .sort({ date: -1, createdAt: -1 })
      .lean(),
    DailyClosing.find(dateFilter).lean(),
    SetAside.find({ ...dateFilter, status: 'recorded' }).lean(),
    Advance.find({ ...dateFilter, status: 'recorded' }).lean(),
    Distribution.find({ ...dateFilter, status: 'confirmed' }).lean(),
  ]);

  return buildReport(
    range,
    transactions as unknown as ReportTransaction[],
    closings,
    {
      setAsidePaise: setAsides.reduce((total, entry) => total + entry.amountPaise, 0),
      advancePaise: advances.reduce((total, entry) => total + entry.amountPaise, 0),
      distributedPaise: distributions.reduce((total, entry) => total + entry.amountPaise, 0),
    },
  );
}

export async function getProfitLoss(query: ReportQuery) {
  const report = await getReport(query);
  return {
    range: report.range,
    profitLoss: report.profitLoss,
    buckets: report.buckets,
    categories: report.categories,
    summary: report.summary,
  };
}

function allocateShares(
  totalPaise: number,
  shares: { partnerId: Types.ObjectId | string; percentageBasisPoints: number }[],
): Map<string, number> {
  let allocatedPaise = 0;

  return new Map(
    shares.map((share, index) => {
      const amountPaise =
        index === shares.length - 1
          ? totalPaise - allocatedPaise
          : Math.round((totalPaise * share.percentageBasisPoints) / 10_000);
      allocatedPaise += amountPaise;
      return [String(share.partnerId), amountPaise];
    }),
  );
}

export async function getPartnerStatement(
  partnerId: string,
  query: ReportQuery,
): Promise<PartnerStatement> {
  if (!Types.ObjectId.isValid(partnerId)) throw badRequest('Invalid partner');

  const [partner, range] = await Promise.all([
    Partner.findById(partnerId).lean(),
    Promise.resolve(resolveRange(query)),
  ]);
  if (!partner) throw notFound('Partner not found');

  const periods = await SharingPeriod.find({
    startDate: { $lte: range.to },
    $or: [{ endDate: { $exists: false } }, { endDate: null }, { endDate: { $gte: range.from } }],
  }).lean();
  const periodIds = periods.map((period) => period._id);
  const dateFilter = { date: { $gte: range.from, $lte: range.to } };

  const [setAsides, advances, distributions] = await Promise.all([
    SetAside.find({ ...dateFilter, periodId: { $in: periodIds }, status: 'recorded' }).lean(),
    Advance.find({ ...dateFilter, partnerId: new Types.ObjectId(partnerId), status: 'recorded' }).lean(),
    Distribution.find({
      ...dateFilter,
      partnerId: new Types.ObjectId(partnerId),
      status: 'confirmed',
    }).lean(),
  ]);

  const entries: PartnerStatementEntry[] = [];
  let allocatedPaise = 0;

  for (const period of periods) {
    const totalPaise = setAsides
      .filter((entry) => String(entry.periodId) === String(period._id))
      .reduce((total, entry) => total + entry.amountPaise, 0);
    if (totalPaise <= 0) continue;

    const sharePaise = allocateShares(totalPaise, period.shares).get(partnerId) ?? 0;
    allocatedPaise += sharePaise;
    if (sharePaise > 0) {
      entries.push({
        date: period.startDate,
        type: 'allocation',
        description: `Sharing allocation for period starting ${isoDate(period.startDate)}`,
        amountPaise: sharePaise,
        status: 'recorded',
      });
    }
  }

  const advancePaise = advances.reduce((total, entry) => total + entry.amountPaise, 0);
  const distributedPaise = distributions.reduce((total, entry) => total + entry.amountPaise, 0);

  for (const advance of advances) {
    entries.push({
      date: advance.date,
      type: 'advance',
      description: advance.note || `Advance taken by ${advance.partnerName}`,
      amountPaise: advance.amountPaise,
      status: 'recorded',
    });
  }

  for (const distribution of distributions) {
    entries.push({
      date: distribution.date,
      type: 'distribution',
      description: distribution.note || `Distribution paid to ${distribution.partnerName}`,
      amountPaise: distribution.amountPaise,
      status: 'confirmed',
    });
  }

  entries.sort((left, right) => new Date(right.date).getTime() - new Date(left.date).getTime());

  return {
    partner: { id: String(partner._id), fullName: partner.fullName },
    range,
    summary: {
      allocatedPaise,
      advancePaise,
      distributedPaise,
      remainingPaise: Math.max(0, allocatedPaise - advancePaise - distributedPaise),
      overAdvancePaise: Math.max(0, advancePaise + distributedPaise - allocatedPaise),
    },
    entries,
  };
}
