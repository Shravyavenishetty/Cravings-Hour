import { z } from 'zod';

export const reportQuerySchema = z.object({
  view: z.enum(['daily', 'weekly', 'monthly', 'custom']).default('daily'),
  date: z.coerce.date().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export const partnerStatementQuerySchema = reportQuerySchema;
