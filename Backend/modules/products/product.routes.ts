import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { authenticate } from '../../shared/middleware/authenticate';
import { resolveTenant } from '../../shared/middleware/resolveTenant';
import { searchHandler } from './product.controller';

const router = Router();

// Both cashier and admin can read the catalog; every query is tenant-scoped.
router.get('/', authenticate, resolveTenant, asyncHandler(searchHandler));

export default router;
