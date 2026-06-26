import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';

import authRoutes from './modules/auth/auth.routes';
import productRoutes from './modules/products/product.routes';
import orderRoutes from './modules/orders/order.routes';
import reportRoutes from './modules/reports/report.routes';
import paymentWebhookRoutes from './modules/payments/payment.routes';

import { notFoundHandler, errorHandler } from './shared/middleware/errorHandler';

export function createApp(): Application {
  const app = express();

  app.use(helmet());
  app.use(cors());

  // Health check (no auth).
  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', uptime: process.uptime() });
  });

  // IMPORTANT: webhook is mounted BEFORE express.json() because it needs the RAW body
  // (its router installs its own raw parser) for HMAC verification.
  app.use('/api/webhooks', paymentWebhookRoutes);

  // JSON parser for the rest of the API.
  app.use(express.json());

  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/reports', reportRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
