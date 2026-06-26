import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { authenticate } from '../../shared/middleware/authenticate';
import { resolveTenant } from '../../shared/middleware/resolveTenant';
import { requireRole } from '../../shared/middleware/requireRole';
import { salesReportHandler } from './report.controller';

const router = Router();

// ADMIN ONLY. A cashier token is rejected with 403 before any data is touched.
router.get(
  '/sales',
  authenticate,
  resolveTenant,
  requireRole('admin'),
  asyncHandler(salesReportHandler),
);

export default router;
