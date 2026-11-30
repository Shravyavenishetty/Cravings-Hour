import { z } from 'zod';

export const createPeriodSchema = z
  .object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date().optional(),
    reason: z.string().trim().min(3).max(200).optional(),
  })
  .strict();

export const closePeriodSchema = z
  .object({
    endDate: z.coerce.date().optional(),
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const createSetAsideSchema = z
  .object({
    periodId: z.string().optional(),
    date: z.coerce.date(),
    source: z.enum(['cash', 'bank']),
    amount: z.number().positive().max(100_000_000),
    note: z.string().trim().max(200).optional(),
  })
  .strict();

export const voidSetAsideSchema = z
  .object({
    reason: z.string().trim().min(3).max(200),
    confirm: z.literal(true),
  })
  .strict();

export const setAsideQuerySchema = z.object({
  periodId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  status: z.enum(['recorded', 'void', 'all']).default('recorded'),
  limit: z.coerce.number().int().min(1).max(200).default(100),
  skip: z.coerce.number().int().min(0).default(0),
});
