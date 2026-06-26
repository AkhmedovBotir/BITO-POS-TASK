import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';
import { JwtPayload, UserRole } from '../types/auth';

const VALID_ROLES: UserRole[] = ['admin', 'cashier'];

function isValidPayload(p: unknown): p is JwtPayload {
  if (typeof p !== 'object' || p === null) return false;
  const obj = p as Record<string, unknown>;
  return (
    typeof obj.sub === 'string' &&
    typeof obj.tenantId === 'string' &&
    obj.tenantId.length > 0 &&
    typeof obj.role === 'string' &&
    VALID_ROLES.includes(obj.role as UserRole)
  );
}

/**
 * Verifies the bearer JWT and attaches a trusted { userId, tenantId, role } context.
 *
 * The MISSING/UNKNOWN TENANT decision lives here (see DECISIONS.md): a token without a
 * non-empty `tenantId` is rejected outright with 401 — we never fall back to a default
 * tenant and never let an "unscoped" request through, because every downstream query is
 * tenant-scoped and an unscoped request is a security hole, not a convenience.
 */
export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    throw AppError.unauthorized('Missing or malformed Authorization header');
  }

  const token = header.slice('Bearer '.length).trim();

  let decoded: unknown;
  try {
    decoded = jwt.verify(token, env.jwtSecret);
  } catch {
    throw AppError.unauthorized('Invalid or expired token');
  }

  if (!isValidPayload(decoded)) {
    // A token that carries no tenant (or an invalid role) cannot be trusted to scope data.
    throw AppError.unauthorized('Token is missing a valid tenant or role');
  }

  req.auth = {
    userId: decoded.sub,
    tenantId: decoded.tenantId,
    role: decoded.role,
  };

  next();
}
