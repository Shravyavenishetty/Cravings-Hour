import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier');

export const createPartnerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(7).max(20),
    email: z.string().trim().email().max(150).optional(),
    joiningDate: z.coerce.date().optional(),
    notes: z.string().trim().max(1000).optional(),
    createLogin: z.boolean().default(false),
    password: z.string().min(8).max(128).optional(),
  })
  .strict()
  .refine((value) => !value.createLogin || Boolean(value.email), {
    message: 'Email is required when creating a login',
    path: ['email'],
  })
  .refine((value) => !value.createLogin || Boolean(value.password), {
    message: 'Password is required when creating a login',
    path: ['password'],
  });

export const updatePartnerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().min(7).max(20).optional(),
    email: z.string().trim().email().max(150).optional(),
    joiningDate: z.coerce.date().optional(),
    notes: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update',
  });

export const updatePartnerStatusSchema = z
  .object({
    status: z.enum(['active', 'inactive']),
    reason: z.string().trim().min(3).max(500),
    confirm: z.literal(true),
  })
  .strict();
