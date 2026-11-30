import { useQuery } from '@tanstack/react-query';
import {
  CategoryBreakdownChart,
  PaymentModeChart,
  PeriodBarChart,
  ProfitWaterfallChart,
} from '../components/Charts';
import { Card, EmptyState, PageHeader } from '../components/ui';
import { useAuth } from '../context/AuthProvider';
import { api } from '../lib/api';
import { formatCurrency, formatDate, formatPercent, toDateInputValue } from '../lib/format';
import type {
  AuditResponse,
  CashBankAccount,
  OwnershipOverview,
  PartnersResponse,
  ReportData,
  SharingOverview,
  TransactionSummary,
} from '../types';

function SummaryCard({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <Card className="p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-500">{label}</p>
      <p className="mt-2 text-2xl font-bold text-ink-900">{value}</p>
      {note && <p className="mt-1 text-xs text-ink-500">{note}</p>}
    </Card>
  );
}

export function DashboardPage() {
  const { user } = useAuth();

  const partnersQuery = useQuery({
    queryKey: ['partners'],
    queryFn: () => api<PartnersResponse>('/partners'),
  });
  const ownershipQuery = useQuery({
    queryKey: ['ownership'],
    queryFn: () => api<OwnershipOverview>('/ownership'),
  });
  const auditQuery = useQuery({
    queryKey: ['audit', 'count'],
    queryFn: () => api<AuditResponse>('/audit?limit=1'),
  });
  const today = toDateInputValue(undefined);
  const summaryQuery = useQuery({
    queryKey: ['dashboard-summary', today],
    queryFn: () => api<TransactionSummary>(`/transactions/summary?from=${today}`),
  });
  const cashBankQuery = useQuery({
    queryKey: ['cash-bank'],
    queryFn: () => api<{ accounts: CashBankAccount[] }>('/cash-bank'),
  });
  const sharingQuery = useQuery({
    queryKey: ['sharing', 'overview'],
    queryFn: () => api<SharingOverview>('/sharing/overview'),
  });
  const weeklyReportQuery = useQuery({
    queryKey: ['dashboard-weekly-report', today],
    queryFn: () => api<ReportData>(`/reports/overview?view=weekly&date=${today}`),
  });

  const partners = partnersQuery.data?.partners ?? [];
  const activeShares = ownershipQuery.data?.active?.shares ?? [];
  const totalBasisPoints = activeShares.reduce((sum, share) => sum + share.percentageBasisPoints, 0);

  const accounts = cashBankQuery.data?.accounts ?? [];
  const accountBalance = (key: CashBankAccount['key']) =>
    accounts.find((account) => account.key === key)?.balancePaise ?? 0;
  const summary = summaryQuery.data;

  return (
    <>
      <PageHeader
        title={`Good day, ${user?.name?.split(' ')[0] ?? 'Partner'}`}
        subtitle="Daily sales, purchases, expenses and cash movements are ready to record."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard label="Active Partners" value={String(partners.length)} note="Partners with access" />
        <SummaryCard
          label="Ownership Configured"
          value={activeShares.length ? formatPercent(totalBasisPoints) : 'Not set'}
          note={activeShares.length ? `${activeShares.length} partners in arrangement` : 'Create an arrangement'}
        />
        <SummaryCard
          label="Arrangement Effective"
          value={formatDate(ownershipQuery.data?.active?.effectiveDate)}
          note="Current ownership period"
        />
        <SummaryCard
          label="Audit Events"
          value={auditQuery.data ? String(auditQuery.data.total) : '—'}
          note="Recorded actions"
        />
      </div>

      <Card className="mt-6">
        <h2 className="text-lg font-bold text-ink-900">Financial overview</h2>
        <p className="mt-1 text-sm text-ink-500">Today’s activity and current balances across all accounts.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Today's sales", value: summary?.salePaise },
            { label: "Today's purchases", value: summary?.purchasePaise },
            { label: "Today's expenses", value: summary?.expensePaise },
            { label: "Today's net", value: summary?.netPaise },
            { label: 'Stall cash', value: accountBalance('cash') },
            { label: 'Business UPI', value: accountBalance('upi') },
            { label: 'Bank account', value: accountBalance('bank') },
            { label: 'Reserved sharing', value: sharingQuery.data?.sharingBalancePaise },
            { label: 'Entries today', value: summary?.count, count: true },
          ].map((metric) => (
            <div key={metric.label} className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-medium text-ink-500">{metric.label}</p>
              <p className="mt-2 text-xl font-semibold text-ink-900">
                {metric.value === undefined
                  ? '—'
                  : metric.count
                    ? String(metric.value)
                    : formatCurrency(metric.value)}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          {!weeklyReportQuery.data ? (
            <p className="text-sm text-ink-500">Loading weekly chart…</p>
          ) : weeklyReportQuery.data.buckets.length === 0 ? (
            <EmptyState
              title="No weekly trend yet"
              description="Record sales, purchases, or expenses to see your weekly chart."
            />
          ) : (
            <PeriodBarChart
              buckets={weeklyReportQuery.data.buckets}
              title="This Week — Sales, Purchases & Expenses"
            />
          )}
        </Card>

        <Card className="space-y-6">
          {!weeklyReportQuery.data ? (
            <p className="text-sm text-ink-500">Loading breakdown…</p>
          ) : (
            <>
              <PaymentModeChart paymentModes={weeklyReportQuery.data.paymentModes} />
              <CategoryBreakdownChart
                categories={weeklyReportQuery.data.categories}
                title="This Week — Top Categories"
              />
            </>
          )}
        </Card>
      </div>

      {weeklyReportQuery.data && (
        <div className="mt-6 grid gap-6 xl:grid-cols-2">
          <Card>
            <ProfitWaterfallChart
              salesPaise={weeklyReportQuery.data.profitLoss.salesPaise}
              purchasesPaise={weeklyReportQuery.data.profitLoss.purchasesPaise}
              grossProfitPaise={weeklyReportQuery.data.profitLoss.grossProfitPaise}
              expensesPaise={weeklyReportQuery.data.profitLoss.expensesPaise}
              netProfitPaise={weeklyReportQuery.data.profitLoss.netProfitPaise}
            />
          </Card>

          <Card>
            <h3 className="mb-3 text-sm font-semibold text-ink-900">Account Balances Distribution</h3>
            {(() => {
              const balanceItems = [
                { label: 'Stall cash', value: accountBalance('cash'), color: 'bg-brand-400' },
                { label: 'Business UPI', value: accountBalance('upi'), color: 'bg-brand-800' },
                { label: 'Bank account', value: accountBalance('bank'), color: 'bg-brand-600' },
                {
                  label: 'Reserved sharing',
                  value: sharingQuery.data?.sharingBalancePaise ?? 0,
                  color: 'bg-brand-500',
                },
              ];
              const maxBalance = Math.max(100, ...balanceItems.map((b) => Math.abs(b.value)));
              return (
                <div className="space-y-3">
                  {balanceItems.map((item) => {
                    const pct =
                      item.value <= 0 ? 0 : Math.max(3, Math.round((item.value / maxBalance) * 100));
                    return (
                      <div key={item.label}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-ink-700">{item.label}</span>
                          <span className="font-semibold text-ink-900">
                            {formatCurrency(item.value)}
                          </span>
                        </div>
                        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${item.color}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </Card>
        </div>
      )}
    </>
  );
}
