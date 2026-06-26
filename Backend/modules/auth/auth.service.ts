import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../shared/errors/AppError';
import { JwtPayload } from '../../shared/types/auth';
import { User, verifyPassword } from './user.model';
import { Tenant } from '../tenants/tenant.model';

export interface LoginResult {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    tenantId: string;
  };
}

export async function login(email: string, password: string): Promise<LoginResult> {
  // We must explicitly select passwordHash because it is `select: false` in the schema.
  const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');

  // Constant-ish failure path: identical error whether the user or password is wrong.
  if (!user) {
    throw AppError.unauthorized('Invalid credentials');
  }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    throw AppError.unauthorized('Invalid credentials');
  }

  const tenant = await Tenant.findById(user.tenantId).select({ isActive: 1 }).lean();
  if (!tenant || !tenant.isActive) {
    throw AppError.unauthorized('Tenant is not active');
  }

  const payload: JwtPayload = {
    sub: user._id.toString(),
    tenantId: user.tenantId.toString(),
    role: user.role,
  };

  const token = jwt.sign(payload, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  } as SignOptions);

  return {
    token,
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId.toString(),
    },
  };
}
