import { z } from 'zod';

const balanceSnapshotSchema = z
  .object({
    cash: z.number().nonnegative().max(100_000_000),
    upi: z.number().nonnegative().max(100_000_000),
    bank: z.number().nonnegative().max(100_000_000),
    sharing: z.number().nonnegative().max(100_000_000),
  })
  .strict();

export const saveClosingSchema = z
  .object({
    date: z.coerce.date(),
    actual: balanceSnapshotSchema,
    notes: z.string().trim().max(500).optional(),
  })
  .strict();

export const confirmClosingSchema = z
  .object({
    reason: z.string().trim().min(3).max(200).optional(),
    confirm: z.literal(true),
  })
  .strict();

export const closingDateQuerySchema = z.object({
  date: z.coerce.date(),
});

export const closingListQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});
