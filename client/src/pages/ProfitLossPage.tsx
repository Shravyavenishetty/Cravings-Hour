import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExportButtons } from '../components/ExportButtons';
import {
  CategoryBreakdownChart,
  PeriodBarChart,
  ProfitWaterfallChart,
} from '../components/Charts';
import { ReportControls } from '../components/ReportControls';
import { Card, EmptyState, PageHeader } from '../components/ui';
import { ApiError, api } from '../lib/api';
import type { ExportRow } from '../lib/export';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import { reportParams, reportQueryKey } from '../lib/reportQuery';
import type { ProfitLossResponse, ReportView } from '../types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function ProfitLossPage() {
  const [view, setView] = useState<ReportView>('daily');
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const rangeReady = view !== 'custom' || Boolean(from && to);
  const params = reportParams(view, date, from, to).toString();
  const key = reportQueryKey('profit-loss', view, date, from, to);

  const query = useQuery({
    queryKey: key,
    queryFn: () => api<ProfitLossResponse>(`/reports/profit-loss?${params}`),
    enabled: rangeReady,
  });

  const data = query.data;
  const filePrefix = `cravings-hour-profit-loss-${data?.range.label.replace(/[^0-9-]/g, '-') ?? view}`;

  const summaryRows: ExportRow[] = data
    ? [
        ['Sales', formatCurrency(data.profitLoss.salesPaise)],
        ['Purchases', formatCurrency(data.profitLoss.purchasesPaise)],
        ['Gross profit', formatCurrency(data.profitLoss.grossProfitPaise)],
        ['Operating expenses', formatCurrency(data.profitLoss.expensesPaise)],
        ['Net profit', formatCurrency(data.profitLoss.netProfitPaise)],
        ['Margin', formatPercent(data.profitLoss.marginBasisPoints)],
      ]
    : [];

  const bucketRows: ExportRow[] = (data?.buckets ?? []).map((bucket) => [
    bucket.key,
    formatCurrency(bucket.salePaise),
    formatCurrency(bucket.purchasePaise),
    formatCurrency(bucket.expensePaise),
    formatCurrency(bucket.netPaise),
  ]);

  const categoryRows: ExportRow[] = (data?.categories ?? []).map((category) => [
    category.label,
    formatCurrency(category.salePaise),
    formatCurrency(category.purchasePaise),
    formatCurrency(category.expensePaise),
    formatCurrency(category.netPaise),
  ]);

  return (
    <>
      <PageHeader
        title="Profit & Loss"
        subtitle="Simplified estimate from recorded sales, purchases and operating expenses."
      />

      <ReportControls
        view={view}
        date={date}
        from={from}
        to={to}
        onView={setView}
        onDate={setDate}
        onFrom={setFrom}
        onTo={setTo}
      />

      {query.isError && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {errorMessage(query.error, 'Could not load the profit and loss estimate')}
        </p>
      )}

      {!rangeReady ? (
        <Card><p className="text-sm text-ink-500">Choose both dates for a custom range.</p></Card>
      ) : !data ? (
        <Card><p className="text-sm text-ink-500">Loading estimate…</p></Card>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-ink-900">{data.range.label}</h2>
                <p className="mt-1 text-sm text-ink-500">
                  {formatDate(data.range.from)} to {formatDate(data.range.to)}
                </p>
              </div>
              <ExportButtons
                filename={`${filePrefix}-summary`}
                title="Cravings Hour — Profit & Loss"
                subtitle={data.range.label}
                headers={['Metric', 'Value']}
                rows={summaryRows}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                  <tr>
                    <th className="px-4 py-3 text-right font-medium">Sales</th>
                    <th className="px-4 py-3 text-right font-medium">Purchases</th>
                    <th className="px-4 py-3 text-right font-medium">Gross profit</th>
                    <th className="px-4 py-3 text-right font-medium">Operating expenses</th>
                    <th className="px-4 py-3 text-right font-medium">Net profit</th>
                    <th className="px-4 py-3 text-right font-medium">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(data.profitLoss.salesPaise)}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(data.profitLoss.purchasesPaise)}
                    </td>
                    <td className={`px-4 py-4 text-right font-semibold ${data.profitLoss.grossProfitPaise < 0 ? 'text-red-700' : 'text-ink-900'}`}>
                      {formatCurrency(data.profitLoss.grossProfitPaise)}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(data.profitLoss.expensesPaise)}
                    </td>
                    <td className={`px-4 py-4 text-right text-base font-bold ${data.profitLoss.netProfitPaise < 0 ? 'text-red-700' : 'text-ink-900'}`}>
                      {formatCurrency(data.profitLoss.netProfitPaise)}
                    </td>
                    <td className="px-4 py-4 text-right font-bold text-brand-800">
                      {formatPercent(data.profitLoss.marginBasisPoints)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              {data.buckets.length === 0 ? (
                <EmptyState title="No trend data" description="Record transactions to see period charts." />
              ) : (
                <PeriodBarChart buckets={data.buckets} title="Revenue vs Costs by Period" />
              )}
            </Card>
            <Card className="space-y-6">
              <ProfitWaterfallChart
                salesPaise={data.profitLoss.salesPaise}
                purchasesPaise={data.profitLoss.purchasesPaise}
                grossProfitPaise={data.profitLoss.grossProfitPaise}
                expensesPaise={data.profitLoss.expensesPaise}
                netProfitPaise={data.profitLoss.netProfitPaise}
              />
              <CategoryBreakdownChart categories={data.categories} />
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-ink-900">Period breakdown</h2>
              <ExportButtons
                filename={`${filePrefix}-periods`}
                title="Cravings Hour — Profit & Loss by Period"
                subtitle={data.range.label}
                headers={['Period', 'Sales', 'Purchases', 'Expenses', 'Net']}
                rows={bucketRows}
              />
            </div>
            {bucketRows.length === 0 ? (
              <div className="p-5"><EmptyState title="No activity" description="No recorded entries in this period." /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Period</th>
                      <th className="px-4 py-3 text-right font-medium">Sales</th>
                      <th className="px-4 py-3 text-right font-medium">Purchases</th>
                      <th className="px-4 py-3 text-right font-medium">Expenses</th>
                      <th className="px-4 py-3 text-right font-medium">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.buckets.map((bucket) => (
                      <tr key={bucket.key} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium text-ink-900">{bucket.key}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(bucket.salePaise)}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(bucket.purchasePaise)}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(bucket.expensePaise)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(bucket.netPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-6 overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-ink-900">By category</h2>
              <ExportButtons
                filename={`${filePrefix}-categories`}
                title="Cravings Hour — Profit & Loss by Category"
                subtitle={data.range.label}
                headers={['Category', 'Sales', 'Purchases', 'Expenses', 'Net']}
                rows={categoryRows}
              />
            </div>
            {categoryRows.length === 0 ? (
              <div className="p-5"><EmptyState title="No categories" description="Record transactions to see this breakdown." /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 text-right font-medium">Net</th>
                      <th className="px-4 py-3 text-right font-medium">Entries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.categories.map((category) => (
                      <tr key={category.key} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium text-ink-900">{category.label}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(category.netPaise)}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{category.count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}
