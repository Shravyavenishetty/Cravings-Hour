import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ExportButtons } from '../components/ExportButtons';
import {
  CategoryBreakdownChart,
  PaymentModeChart,
  PeriodBarChart,
} from '../components/Charts';
import { ReportControls } from '../components/ReportControls';
import { Badge, Card, EmptyState, Field, PageHeader, inputClass } from '../components/ui';
import { ApiError, api } from '../lib/api';
import type { ExportRow } from '../lib/export';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import { reportParams, reportQueryKey } from '../lib/reportQuery';
import type { PartnersResponse, PartnerStatement, ReportData, ReportView } from '../types';

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function ReportsPage() {
  const [view, setView] = useState<ReportView>('daily');
  const [date, setDate] = useState(() => toDateInputValue(undefined));
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [partnerId, setPartnerId] = useState('');

  const rangeReady = view !== 'custom' || Boolean(from && to);
  const params = reportParams(view, date, from, to).toString();
  const key = reportQueryKey('reports', view, date, from, to);

  const reportQuery = useQuery({
    queryKey: key,
    queryFn: () => api<ReportData>(`/reports/overview?${params}`),
    enabled: rangeReady,
  });

  const partnersQuery = useQuery({
    queryKey: ['partners'],
    queryFn: () => api<PartnersResponse>('/partners'),
  });

  const statementQuery = useQuery({
    queryKey: [...key, 'partner', partnerId],
    queryFn: () =>
      api<PartnerStatement>(`/reports/partners/${partnerId}/statement?${params}`),
    enabled: rangeReady && Boolean(partnerId),
  });

  const report = reportQuery.data;
  const statement = statementQuery.data;
  const partners = partnersQuery.data?.partners.filter((entry) => entry.status === 'active') ?? [];

  const summaryRows: ExportRow[] = report
    ? [
        ['Sales', formatCurrency(report.summary.salePaise)],
        ['Purchases', formatCurrency(report.summary.purchasePaise)],
        ['Expenses', formatCurrency(report.summary.expensePaise)],
        ['Net', formatCurrency(report.summary.netPaise)],
        ['Gross profit', formatCurrency(report.profitLoss.grossProfitPaise)],
        ['Net profit', formatCurrency(report.profitLoss.netProfitPaise)],
        ['Margin', formatPercent(report.profitLoss.marginBasisPoints)],
        ['Entries', report.summary.count],
        ['Confirmed closings', report.closings.confirmed],
      ]
    : [];

  const categoryRows: ExportRow[] = (report?.categories ?? []).map((category) => [
    category.label,
    formatCurrency(category.salePaise),
    formatCurrency(category.purchasePaise),
    formatCurrency(category.expensePaise),
    formatCurrency(category.netPaise),
    category.count,
  ]);

  const bucketRows: ExportRow[] = (report?.buckets ?? []).map((bucket) => [
    bucket.key,
    formatCurrency(bucket.salePaise),
    formatCurrency(bucket.purchasePaise),
    formatCurrency(bucket.expensePaise),
    formatCurrency(bucket.netPaise),
    bucket.count,
  ]);

  const transactionRows: ExportRow[] = (report?.transactions ?? []).map((transaction) => [
    formatDate(transaction.date),
    transaction.type,
    transaction.category || '—',
    transaction.supplier || '—',
    transaction.description || '—',
    formatCurrency(transaction.cashPaise),
    formatCurrency(transaction.upiPaise),
    formatCurrency(transaction.amountPaise),
    transaction.createdByName,
  ]);

  const statementRows: ExportRow[] = (statement?.entries ?? []).map((entry) => [
    formatDate(entry.date),
    entry.type,
    entry.description,
    formatCurrency(entry.amountPaise),
    entry.status,
  ]);

  const filePrefix = `cravings-hour-${report?.range.label.replace(/[^0-9-]/g, '-') ?? view}`;

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="View daily, weekly, monthly or custom ledger summaries and export them."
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

      {(reportQuery.isError || statementQuery.isError) && (
        <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {errorMessage(
            reportQuery.error ?? statementQuery.error,
            'Could not load the report',
          )}
        </p>
      )}

      {!rangeReady ? (
        <Card><p className="text-sm text-ink-500">Choose both dates for a custom range.</p></Card>
      ) : !report ? (
        <Card><p className="text-sm text-ink-500">Loading report…</p></Card>
      ) : (
        <>
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-lg font-bold text-ink-900">{report.range.label}</h2>
                <p className="mt-1 text-sm text-ink-500">
                  {formatDate(report.range.from)} to {formatDate(report.range.to)}
                </p>
              </div>
              <ExportButtons
                filename={`${filePrefix}-summary`}
                title="Cravings Hour — Summary"
                subtitle={report.range.label}
                headers={['Metric', 'Value']}
                rows={summaryRows}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                  <tr>
                    <th className="px-4 py-3 text-right font-medium">Sales</th>
                    <th className="px-4 py-3 text-right font-medium">Purchases</th>
                    <th className="px-4 py-3 text-right font-medium">Expenses</th>
                    <th className="px-4 py-3 text-right font-medium">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(report.summary.salePaise)}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(report.summary.purchasePaise)}
                    </td>
                    <td className="px-4 py-4 text-right font-semibold text-ink-900">
                      {formatCurrency(report.summary.expensePaise)}
                    </td>
                    <td className={`px-4 py-4 text-right text-base font-bold ${report.summary.netPaise < 0 ? 'text-red-700' : 'text-ink-900'}`}>
                      {formatCurrency(report.summary.netPaise)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>

          <div className="mt-6 grid gap-6 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              {report.buckets.length === 0 ? (
                <EmptyState title="No trend data" description="Record transactions to see period charts." />
              ) : (
                <PeriodBarChart buckets={report.buckets} />
              )}
            </Card>
            <Card className="space-y-6">
              <PaymentModeChart paymentModes={report.paymentModes} />
              <CategoryBreakdownChart categories={report.categories} />
            </Card>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Card className="overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <h2 className="font-semibold text-ink-900">By category</h2>
                <ExportButtons
                  filename={`${filePrefix}-categories`}
                  title="Cravings Hour — Category Report"
                  subtitle={report.range.label}
                  headers={['Category', 'Sales', 'Purchases', 'Expenses', 'Net', 'Entries']}
                  rows={categoryRows}
                />
              </div>
              {categoryRows.length === 0 ? (
                <div className="p-5"><EmptyState title="No categories" description="Record transactions to see this breakdown." /></div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Category</th>
                        <th className="px-4 py-3 text-right font-medium">Net</th>
                        <th className="px-4 py-3 text-right font-medium">Entries</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.categories.map((category) => (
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

            <Card className="overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <h2 className="font-semibold text-ink-900">By payment mode</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Mode</th>
                      <th className="px-4 py-3 text-right font-medium">In</th>
                      <th className="px-4 py-3 text-right font-medium">Out</th>
                      <th className="px-4 py-3 text-right font-medium">Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.paymentModes.map((mode) => (
                      <tr key={mode.key} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-medium capitalize text-ink-900">{mode.key}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(mode.inPaise)}</td>
                        <td className="px-4 py-3 text-right text-ink-700">{formatCurrency(mode.outPaise)}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(mode.netPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </div>

          <Card className="mt-6 overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <h2 className="font-semibold text-ink-900">Period buckets</h2>
              <ExportButtons
                filename={`${filePrefix}-buckets`}
                title="Cravings Hour — Period Buckets"
                subtitle={report.range.label}
                headers={['Period', 'Sales', 'Purchases', 'Expenses', 'Net', 'Entries']}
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
                    {report.buckets.map((bucket) => (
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
              <h2 className="font-semibold text-ink-900">Transactions</h2>
              <ExportButtons
                filename={`${filePrefix}-transactions`}
                title="Cravings Hour — Transactions"
                subtitle={report.range.label}
                headers={['Date', 'Type', 'Category', 'Supplier', 'Description', 'Cash', 'UPI', 'Amount', 'By']}
                rows={transactionRows}
              />
            </div>
            {transactionRows.length === 0 ? (
              <div className="p-5"><EmptyState title="No transactions" description="No recorded entries in this period." /></div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                    <tr>
                      <th className="px-4 py-3 font-medium">Date</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Category</th>
                      <th className="px-4 py-3 font-medium">Supplier</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.transactions.map((transaction) => (
                      <tr key={transaction._id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 text-ink-700">{formatDate(transaction.date)}</td>
                        <td className="px-4 py-3"><Badge tone={transaction.type === 'sale' ? 'green' : 'slate'}>{transaction.type}</Badge></td>
                        <td className="px-4 py-3 text-ink-700">{transaction.category || '—'}</td>
                        <td className="px-4 py-3 text-ink-500">{transaction.supplier || '—'}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(transaction.amountPaise)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="mt-6">
            <Field label="Partner statement">
              <select className={inputClass} value={partnerId} onChange={(event) => setPartnerId(event.target.value)}>
                <option value="">Select a partner</option>
                {partners.map((partner) => (
                  <option key={partner._id} value={partner._id}>{partner.fullName}</option>
                ))}
              </select>
            </Field>
          </Card>

          {partnerId && statement && (
            <Card className="mt-6 overflow-hidden p-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
                <div>
                  <h2 className="font-semibold text-ink-900">{statement.partner.fullName}</h2>
                  <p className="text-sm text-ink-500">
                    Allocated {formatCurrency(statement.summary.allocatedPaise)} · Remaining {formatCurrency(statement.summary.remainingPaise)}
                  </p>
                </div>
                <ExportButtons
                  filename={`${filePrefix}-${statement.partner.fullName.toLowerCase().replace(/\s+/g, '-')}`}
                  title={`${statement.partner.fullName} — Partner Statement`}
                  subtitle={statement.range.label}
                  headers={['Date', 'Type', 'Description', 'Amount', 'Status']}
                  rows={statementRows}
                />
              </div>
              {statementRows.length === 0 ? (
                <div className="p-5"><EmptyState title="No partner activity" description="No allocations, advances or distributions in this period." /></div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-sm">
                    <thead className="bg-slate-50 text-xs uppercase tracking-wide text-ink-500">
                      <tr>
                        <th className="px-4 py-3 font-medium">Date</th>
                        <th className="px-4 py-3 font-medium">Activity</th>
                        <th className="px-4 py-3 font-medium">Description</th>
                        <th className="px-4 py-3 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {statement.entries.map((entry, index) => (
                        <tr key={`${entry.type}-${entry.date}-${index}`} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3 text-ink-700">{formatDate(entry.date)}</td>
                          <td className="px-4 py-3 capitalize text-ink-700">{entry.type}</td>
                          <td className="px-4 py-3 text-ink-500">{entry.description}</td>
                          <td className="px-4 py-3 text-right font-semibold text-ink-900">{formatCurrency(entry.amountPaise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </>
  );
}
