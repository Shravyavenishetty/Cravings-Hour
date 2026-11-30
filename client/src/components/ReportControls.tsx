import { Field, inputClass } from './ui';
import type { ReportView } from '../types';

export function ReportControls({
  view,
  date,
  from,
  to,
  onView,
  onDate,
  onFrom,
  onTo,
}: {
  view: ReportView;
  date: string;
  from: string;
  to: string;
  onView: (value: ReportView) => void;
  onDate: (value: string) => void;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Field label="Report view">
        <select
          className={inputClass}
          value={view}
          onChange={(event) => onView(event.target.value as ReportView)}
        >
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
          <option value="custom">Custom range</option>
        </select>
      </Field>
      {view === 'custom' ? (
        <>
          <Field label="From date">
            <input className={inputClass} type="date" value={from} onChange={(event) => onFrom(event.target.value)} />
          </Field>
          <Field label="To date">
            <input className={inputClass} type="date" value={to} onChange={(event) => onTo(event.target.value)} />
          </Field>
        </>
      ) : (
        <Field label="Date in period">
          <input className={inputClass} type="date" value={date} onChange={(event) => onDate(event.target.value)} />
        </Field>
      )}
    </div>
  );
}
