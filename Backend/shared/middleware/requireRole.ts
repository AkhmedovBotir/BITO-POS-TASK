import { NextFunction, Request, Response } from 'express';
import { AppError } from '../errors/AppError';
import { UserRole } from '../types/auth';

/** Guards a route so only the listed roles may proceed. Requires `authenticate` first. */
export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      throw AppError.unauthorized('Authentication required');
    }
    if (!roles.includes(req.auth.role)) {
      throw AppError.forbidden('You do not have permission to access this resource');
    }
    next();
  };
}
