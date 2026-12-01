import { useState } from 'react';
import { formatCurrency } from '../lib/format';

export interface BucketPoint {
  key: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
}

export interface CategoryPoint {
  key: string;
  label: string;
  salePaise: number;
  purchasePaise: number;
  expensePaise: number;
  netPaise: number;
}

export function PeriodBarChart({
  buckets,
  title = 'Sales, Purchases & Expenses by Period',
}: {
  buckets: BucketPoint[];
  title?: string;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (buckets.length === 0) return null;

  const maxPaise = Math.max(
    100,
    ...buckets.flatMap((b) => [b.salePaise, b.purchasePaise, b.expensePaise]),
  );
  const chartHeight = 200;
  const svgWidth = Math.max(640, buckets.length * 76 + 64);
  const plotWidth = svgWidth - 64;
  const groupWidth = plotWidth / buckets.length;
  const barWidth = Math.max(10, Math.min(26, (groupWidth - 24) / 3));

  const ticks = [1, 0.75, 0.5, 0.25, 0];
  const totals = buckets.reduce(
    (acc, b) => ({
      salePaise: acc.salePaise + b.salePaise,
      purchasePaise: acc.purchasePaise + b.purchasePaise,
      expensePaise: acc.expensePaise + b.expensePaise,
      netPaise: acc.netPaise + b.netPaise,
    }),
    { salePaise: 0, purchasePaise: 0, expensePaise: 0, netPaise: 0 },
  );

  const activeBucket = hoveredIndex !== null ? buckets[hoveredIndex] : null;

  return (
    <div className="flex h-full flex-col justify-between gap-4">
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink-900">{title}</h3>
          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-700">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#401d13]" />
              Sales
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#9f816e]" />
              Purchases
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#dfbda3]" />
              Expenses
            </span>
          </div>
        </div>

        <div className="mb-3 flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-ink-700">
          {activeBucket ? (
            <>
              <span className="font-semibold text-ink-900">{activeBucket.key}</span>
              <span>Sales: <strong>{formatCurrency(activeBucket.salePaise)}</strong></span>
              <span>Purchases: <strong>{formatCurrency(activeBucket.purchasePaise)}</strong></span>
              <span>Expenses: <strong>{formatCurrency(activeBucket.expensePaise)}</strong></span>
              <span className="ml-auto font-semibold text-ink-900">
                Net: {formatCurrency(activeBucket.netPaise)}
              </span>
            </>
          ) : (
            <span className="text-ink-500">Hover over a day/period bar to inspect exact amounts.</span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight + 28}`}
          className="h-64 w-full min-w-[420px]"
          role="img"
          aria-label={title}
        >
          {ticks.map((ratio) => {
            const y = 12 + (1 - ratio) * (chartHeight - 12);
            const labelVal = Math.round((maxPaise * ratio) / 100);
            return (
              <g key={ratio}>
                <line
                  x1={46}
                  y1={y}
                  x2={svgWidth - 8}
                  y2={y}
                  stroke="#f0e8e1"
                  strokeDasharray={ratio === 0 ? undefined : '3 3'}
                />
                <text
                  x={40}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#7f4e3c] text-[10px]"
                >
                  ₹{labelVal >= 1000 ? `${(labelVal / 1000).toFixed(1)}k` : labelVal}
                </text>
              </g>
            );
          })}

          {buckets.map((bucket, idx) => {
            const groupX = 52 + idx * groupWidth;
            const totalBarsW = barWidth * 3 + 6;
            const startX = groupX + (groupWidth - totalBarsW) / 2;
            const bars = [
              { value: bucket.salePaise, color: '#401d13', label: 'Sales' },
              { value: bucket.purchasePaise, color: '#9f816e', label: 'Purchases' },
              { value: bucket.expensePaise, color: '#dfbda3', label: 'Expenses' },
            ];

            return (
              <g
                key={bucket.key}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                className="cursor-pointer"
              >
                <rect
                  x={groupX}
                  y={8}
                  width={groupWidth}
                  height={chartHeight}
                  fill={hoveredIndex === idx ? '#f8efe8' : 'transparent'}
                  rx={6}
                />
                {bars.map((bar, barIdx) => {
                  const h = Math.max(bar.value > 0 ? 3 : 0, (bar.value / maxPaise) * (chartHeight - 12));
                  const x = startX + barIdx * (barWidth + 3);
                  const y = chartHeight - h;
                  return (
                    <rect
                      key={bar.label}
                      x={x}
                      y={y}
                      width={barWidth}
                      height={h}
                      rx={3}
                      fill={bar.color}
                    >
                      <title>{`${bucket.key} — ${bar.label}: ${formatCurrency(bar.value)}`}</title>
                    </rect>
                  );
                })}
                <text
                  x={groupX + groupWidth / 2}
                  y={chartHeight + 18}
                  textAnchor="middle"
                  className="fill-[#401d13] text-[10px] font-medium"
                >
                  {bucket.key.length > 10 ? bucket.key.slice(-5) : bucket.key}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-4">
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-ink-500">Total Sales</p>
          <p className="mt-0.5 text-sm font-bold text-ink-900">{formatCurrency(totals.salePaise)}</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-ink-500">Total Purchases</p>
          <p className="mt-0.5 text-sm font-bold text-ink-900">{formatCurrency(totals.purchasePaise)}</p>
        </div>
        <div className="rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-ink-500">Total Expenses</p>
          <p className="mt-0.5 text-sm font-bold text-ink-900">{formatCurrency(totals.expensePaise)}</p>
        </div>
        <div className="rounded-lg bg-brand-50 px-3 py-2">
          <p className="text-brand-800">Net</p>
          <p className={`mt-0.5 text-sm font-bold ${totals.netPaise < 0 ? 'text-red-700' : 'text-brand-900'}`}>
            {formatCurrency(totals.netPaise)}
          </p>
        </div>
      </div>
    </div>
  );
}

export function CategoryBreakdownChart({
  categories,
  title = 'Category Volume',
}: {
  categories: CategoryPoint[];
  title?: string;
}) {
  if (categories.length === 0) return null;

  const top = [...categories]
    .sort(
      (a, b) =>
        b.salePaise + b.purchasePaise + b.expensePaise -
        (a.salePaise + a.purchasePaise + a.expensePaise),
    )
    .slice(0, 8);

  const maxTotal = Math.max(
    100,
    ...top.map((c) => Math.max(c.salePaise, c.purchasePaise + c.expensePaise, Math.abs(c.netPaise))),
  );

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-ink-900">{title}</h3>
      <div className="space-y-3">
        {top.map((cat) => {
          const isIncome = cat.salePaise >= cat.purchasePaise + cat.expensePaise;
          const amount = isIncome ? cat.salePaise : cat.purchasePaise + cat.expensePaise;
          const pct = Math.max(3, Math.round((amount / maxTotal) * 100));
          return (
            <div key={cat.key}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-ink-900">{cat.label}</span>
                <span className="font-semibold text-ink-700">
                  {isIncome ? '+' : '-'}
                  {formatCurrency(amount)}
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${isIncome ? 'bg-brand-800' : 'bg-brand-400'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PaymentModeChart({
  paymentModes,
}: {
  paymentModes: { key: string; inPaise: number; outPaise: number; netPaise: number }[];
}) {
  const totalIn = paymentModes.reduce((sum, m) => sum + m.inPaise, 0);
  const cash = paymentModes.find((m) => m.key === 'cash');
  const upi = paymentModes.find((m) => m.key === 'upi');
  const cashPct = totalIn > 0 ? Math.round(((cash?.inPaise ?? 0) / totalIn) * 100) : 0;
  const upiPct = totalIn > 0 ? 100 - cashPct : 0;

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-ink-900">Collections Split (Cash vs UPI)</h3>
      {totalIn === 0 ? (
        <p className="text-xs text-ink-500">No incoming collections recorded in this range.</p>
      ) : (
        <>
          <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-100">
            {cashPct > 0 && (
              <div
                className="bg-brand-400 transition-all"
                style={{ width: `${cashPct}%` }}
                title={`Cash: ${formatCurrency(cash?.inPaise ?? 0)}`}
              />
            )}
            {upiPct > 0 && (
              <div
                className="bg-brand-800 transition-all"
                style={{ width: `${upiPct}%` }}
                title={`UPI: ${formatCurrency(upi?.inPaise ?? 0)}`}
              />
            )}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-ink-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-400" />
                <span>Cash ({cashPct}%)</span>
              </div>
              <p className="mt-1 text-sm font-bold text-ink-900">
                {formatCurrency(cash?.inPaise ?? 0)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-ink-600">
                <span className="h-2.5 w-2.5 rounded-sm bg-brand-800" />
                <span>UPI ({upiPct}%)</span>
              </div>
              <p className="mt-1 text-sm font-bold text-ink-900">
                {formatCurrency(upi?.inPaise ?? 0)}
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function ProfitWaterfallChart({
  salesPaise,
  purchasesPaise,
  grossProfitPaise,
  expensesPaise,
  netProfitPaise,
}: {
  salesPaise: number;
  purchasesPaise: number;
  grossProfitPaise: number;
  expensesPaise: number;
  netProfitPaise: number;
}) {
  const maxVal = Math.max(
    100,
    salesPaise,
    purchasesPaise,
    Math.abs(grossProfitPaise),
    expensesPaise,
    Math.abs(netProfitPaise),
  );

  const rows = [
    { label: 'Sales', value: salesPaise, color: 'bg-brand-800' },
    { label: 'Purchases', value: -purchasesPaise, color: 'bg-brand-500' },
    {
      label: 'Gross profit',
      value: grossProfitPaise,
      color: grossProfitPaise >= 0 ? 'bg-brand-700' : 'bg-red-600',
    },
    { label: 'Operating expenses', value: -expensesPaise, color: 'bg-brand-300' },
    {
      label: 'Net profit',
      value: netProfitPaise,
      color: netProfitPaise >= 0 ? 'bg-brand-900' : 'bg-red-600',
    },
  ];

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-ink-900">Profit & Loss Breakdown</h3>
      <div className="space-y-3">
        {rows.map((row) => {
          const pct = row.value === 0 ? 0 : Math.max(3, Math.round((Math.abs(row.value) / maxVal) * 100));
          return (
            <div key={row.label}>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-ink-700">{row.label}</span>
                <span
                  className={`font-semibold ${row.value < 0 ? 'text-red-700' : 'text-ink-900'}`}
                >
                  {formatCurrency(row.value)}
                </span>
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
