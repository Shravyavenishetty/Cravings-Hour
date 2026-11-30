import type { ReportView } from '../types';

export function reportParams(
  view: ReportView,
  date: string,
  from: string,
  to: string,
): URLSearchParams {
  const params = new URLSearchParams({ view });
  if (view === 'custom') {
    if (from) params.set('from', from);
    if (to) params.set('to', to);
  } else if (date) {
    params.set('date', date);
  }
  return params;
}

export function reportQueryKey(
  prefix: string,
  view: ReportView,
  date: string,
  from: string,
  to: string,
): [string, ReportView, string, string, string] {
  return [prefix, view, date, from, to];
}
