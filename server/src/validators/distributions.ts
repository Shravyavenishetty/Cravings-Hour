import { z } from 'zod';

export const createDistributionSchema = z
  .object({
    periodId: z.string().optional(),
    date: z.coerce.date(),
    partnerId: z.string(),
    amount: z.number().positive().max(100_000_000),
    payoutAccount: z.enum(['cash', 'upi', 'bank']),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

export const confirmDistributionSchema = z
  .object({
    confirm: z.literal(true),
  })
  .strict();

export const voidDistributionSchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const distributionQuerySchema = z.object({
  periodId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  status: z.enum(['draft', 'confirmed', 'void', 'all']).default('all'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});

export const distributionOverviewQuerySchema = z.object({
  periodId: z.string().optional(),
});
