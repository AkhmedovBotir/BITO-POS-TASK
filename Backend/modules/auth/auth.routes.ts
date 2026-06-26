import { Router } from 'express';
import { asyncHandler } from '../../shared/utils/asyncHandler';
import { authenticate } from '../../shared/middleware/authenticate';
import { loginHandler, meHandler } from './auth.controller';

const router = Router();

router.post('/login', asyncHandler(loginHandler));
router.get('/me', authenticate, meHandler);

export default router;
