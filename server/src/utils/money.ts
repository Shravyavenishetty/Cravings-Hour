export const PAISE_PER_RUPEE = 100;

export const PERCENTAGE_SCALE = 10_000;

export function rupeesToPaise(amount: number): number {
  if (!Number.isFinite(amount)) throw new Error('Amount must be a finite number');
  const paise = Math.round(amount * PAISE_PER_RUPEE);
  if (!Number.isSafeInteger(paise) || paise < 0) throw new Error('Invalid monetary amount');
  return paise;
}

export function paiseToRupees(paise: number): number {
  return paise / PAISE_PER_RUPEE;
}

export function percentToBasisPoints(percent: number): number {
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    throw new Error('Percentage must be between 0 and 100');
  }
  return Math.round(percent * 100);
}

export function basisPointsToPercent(basisPoints: number): number {
  return basisPoints / 100;
}

export function formatPaise(paise: number): string {
  return `₹${(paise / PAISE_PER_RUPEE).toFixed(2)}`;
}
