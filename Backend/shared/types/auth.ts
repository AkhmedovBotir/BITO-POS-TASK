export type UserRole = 'admin' | 'cashier';

/** The trusted identity derived from a verified JWT and attached to each request. */
export interface AuthContext {
  userId: string;
  tenantId: string;
  role: UserRole;
}

export interface JwtPayload {
  sub: string; // userId
  tenantId: string;
  role: UserRole;
}
