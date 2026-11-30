import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../types/express';
import { AuditLog } from '../models/AuditLog';
import { auditQuerySchema } from '../validators/audit';

export const auditRouter = Router();

auditRouter.get(
  '/',
  asyncHandler(async (req: Request, res: Response) => {
    const query = auditQuerySchema.parse(req.query);
    const filter: Record<string, unknown> = {};

    if (query.action) filter.action = query.action;
    if (query.entityType) filter.entityType = query.entityType;
    if (query.from || query.to) {
      filter.createdAt = {
        ...(query.from ? { $gte: query.from } : {}),
        ...(query.to ? { $lte: query.to } : {}),
      };
    }

    const [entries, total] = await Promise.all([
      AuditLog.find(filter).sort({ createdAt: -1 }).skip(query.skip).limit(query.limit).lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.json({ entries, total, skip: query.skip, limit: query.limit });
  }),
);
