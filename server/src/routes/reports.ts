import { Router, type Request, type Response } from 'express';
import { asyncHandler } from '../types/express';
import { getPartnerStatement, getProfitLoss, getReport } from '../services/report';
import { partnerStatementQuerySchema, reportQuerySchema } from '../validators/reports';

export const reportsRouter = Router();

reportsRouter.get(
  '/overview',
  asyncHandler(async (req: Request, res: Response) => {
    res.json(await getReport(reportQuerySchema.parse(req.query)));
  }),
);

reportsRouter.get(
  '/profit-loss',
  asyncHandler(async (req: Request, res: Response) => {
    res.json(await getProfitLoss(reportQuerySchema.parse(req.query)));
  }),
);

reportsRouter.get(
  '/partners/:id/statement',
  asyncHandler(async (req: Request, res: Response) => {
    const query = partnerStatementQuerySchema.parse(req.query);
    res.json(await getPartnerStatement(String(req.params.id), query));
  }),
);
