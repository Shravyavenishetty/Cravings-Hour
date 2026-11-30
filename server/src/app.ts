import cookieParser from 'cookie-parser';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { env } from './config/env';
import { authenticate } from './middleware/auth';
import { errorHandler, routeNotFound } from './middleware/error';
import { authLimiter } from './middleware/rateLimit';
import { advancesRouter } from './routes/advances';
import { auditRouter } from './routes/audit';
import { authRouter } from './routes/auth';
import { cashBankRouter } from './routes/cashBank';
import { closingRouter } from './routes/closing';
import { distributionsRouter } from './routes/distributions';
import { healthRouter } from './routes/health';
import { menuRouter } from './routes/menu';
import { ordersRouter } from './routes/orders';
import { ownershipRouter } from './routes/ownership';
import { partnersRouter } from './routes/partners';
import { reportsRouter } from './routes/reports';
import { settingsRouter } from './routes/settings';
import { sharingRouter } from './routes/sharing';
import { transactionsRouter } from './routes/transactions';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const allowedOrigins = env.CLIENT_ORIGIN.split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.use((req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin?.replace(/\/+$/, '');
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin!);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }

    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.status(204).end();
      return;
    }

    next();
  });

  app.use('/api', healthRouter);
  app.use('/api/auth', authLimiter, authRouter);
  app.use('/api/partners', authenticate, partnersRouter);
  app.use('/api/ownership', authenticate, ownershipRouter);
  app.use('/api/transactions', authenticate, transactionsRouter);
  app.use('/api/menu', authenticate, menuRouter);
  app.use('/api/orders', authenticate, ordersRouter);
  app.use('/api/cash-bank', authenticate, cashBankRouter);
  app.use('/api/sharing', authenticate, sharingRouter);
  app.use('/api/advances', authenticate, advancesRouter);
  app.use('/api/distributions', authenticate, distributionsRouter);
  app.use('/api/closing', authenticate, closingRouter);
  app.use('/api/reports', authenticate, reportsRouter);
  app.use('/api/settings', authenticate, settingsRouter);
  app.use('/api/audit', authenticate, auditRouter);

  app.use('/api', routeNotFound);
  app.use(errorHandler);

  return app;
}
