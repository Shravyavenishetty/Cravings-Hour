export function endOfDay(value: Date): Date {
  const date = new Date(value);
  date.setHours(23, 59, 59, 999);
  return date;
}

export function buildDateRange(from?: Date, to?: Date): Record<string, unknown> {
  if (!from && !to) return {};

  return {
    date: {
      ...(from ? { $gte: from } : {}),
      ...(to ? { $lte: endOfDay(to) } : {}),
    },
  };
}
