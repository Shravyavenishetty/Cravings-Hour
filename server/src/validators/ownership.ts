import { z } from 'zod';

export const createOwnershipSchema = z
  .object({
    effectiveDate: z.coerce.date(),
    reason: z.string().trim().min(3).max(500),
    confirm: z.literal(true),
    shares: z
      .array(
        z.object({
          partnerId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid partner identifier'),
          percentage: z.number().min(0).max(100),
        }),
      )
      .min(1),
  })
  .strict()
  .refine((value) => value.shares.every((share) => Number.isFinite(share.percentage)), {
    message: 'Percentages must be finite numbers',
    path: ['shares'],
  });
