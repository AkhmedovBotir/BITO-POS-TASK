import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { authenticate } from '../../shared/middleware/authenticate';
import { resolveTenant } from '../../shared/middleware/resolveTenant';
import { requireRole } from '../../shared/middleware/requireRole';
import { getOrderHandler, placeOrderHandler } from './order.controller';

const router = Router();

// Cashiers place orders and view their receipts. Admins may also read.
router.post(
  '/',
  authenticate,
  resolveTenant,
  requireRole('cashier', 'admin'),
  asyncHandler(placeOrderHandler),
);

router.get(
  '/:id',
  authenticate,
  resolveTenant,
  requireRole('cashier', 'admin'),
  asyncHandler(getOrderHandler),
);

export default router;
