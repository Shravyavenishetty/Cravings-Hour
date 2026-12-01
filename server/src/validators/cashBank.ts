import { z } from 'zod';

export const transferAccountKeys = ['cash', 'bank', 'savings', 'electricity'] as const;
export const openingBalanceAccountKeys = ['cash', 'bank', 'upi'] as const;

export const transferSchema = z
  .object({
    date: z.coerce.date(),
    from: z.enum(transferAccountKeys),
    to: z.enum(transferAccountKeys),
    amount: z.number().positive().max(100_000_000),
    note: z.string().trim().max(200).optional(),
  })
  .strict()
  .refine((value) => value.from !== value.to, {
    message: 'Source and destination accounts must be different',
    path: ['to'],
  });

export const voidTransferSchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const movementQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});

export const openingBalanceSchema = z
  .object({
    amount: z.coerce.number().min(0, 'Opening balance cannot be negative').max(100_000_000),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();
