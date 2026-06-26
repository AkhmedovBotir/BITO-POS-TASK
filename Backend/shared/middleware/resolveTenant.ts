import { NextFunction, Request, Response } from 'express';
import { isValidObjectId } from 'mongoose';
import { AppError } from '../errors/AppError';
import { Tenant } from '../../modules/tenants/tenant.model';

/**
 * Confirms the tenant claimed by the token actually exists and is active.
 *
 * `authenticate` already rejects a token with NO tenant. This middleware closes the
 * "UNKNOWN tenant" half of the intentional ambiguity: a well-formed token whose tenant
 * was deleted/disabled (or is a forged but syntactically valid id) is rejected with 401.
 * We deliberately return 401 (not 404) so we never reveal whether a tenant id exists.
 */
export async function resolveTenant(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const auth = req.auth;
  if (!auth) {
    throw AppError.unauthorized('Authentication required');
  }

  if (!isValidObjectId(auth.tenantId)) {
    throw AppError.unauthorized('Unknown tenant');
  }

  const tenant = await Tenant.findById(auth.tenantId).select({ isActive: 1 }).lean();
  if (!tenant || !tenant.isActive) {
    throw AppError.unauthorized('Unknown or inactive tenant');
  }

  next();
}
