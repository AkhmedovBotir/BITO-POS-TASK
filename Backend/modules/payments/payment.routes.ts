import { Router, raw } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { paymentWebhookHandler } from './payment.controller';

const router = Router();

/**
 * Raw body parser scoped to this route only: HMAC verification needs the exact bytes the
 * provider signed. The captured Buffer is stashed on `req.rawBody` for the controller.
 */
router.post(
  '/payment',
  raw({ type: '*/*', limit: '1mb' }),
  (req, _res, next) => {
    req.rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    next();
  },
  asyncHandler(paymentWebhookHandler),
);

export default router;
