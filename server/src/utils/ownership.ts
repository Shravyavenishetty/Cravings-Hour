import { PERCENTAGE_SCALE } from '../utils/money';

export interface PercentageInput {
  partnerId: string;
  percentageBasisPoints: number;
}

export function validateOwnershipShares(inputs: PercentageInput[]): void {
  if (inputs.length === 0) {
    throw new Error('At least one partner is required in an ownership arrangement');
  }

  const seen = new Set<string>();
  for (const input of inputs) {
    if (seen.has(input.partnerId)) {
      throw new Error(`Partner ${input.partnerId} appears more than once`);
    }
    seen.add(input.partnerId);

    if (!Number.isInteger(input.percentageBasisPoints) || input.percentageBasisPoints < 0) {
      throw new Error('Ownership percentages must be non-negative integers in basis points');
    }
  }

  const total = inputs.reduce((sum, input) => sum + input.percentageBasisPoints, 0);
  if (total !== PERCENTAGE_SCALE) {
    throw new Error(`Ownership percentages must total 100% (received ${(total / 100).toFixed(2)}%)`);
  }
}
