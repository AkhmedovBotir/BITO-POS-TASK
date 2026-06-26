import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { FullScreenSpinner } from '../components/ui/Spinner'
import type { UserRole } from '../api/types'

/** Requires a valid session; otherwise bounces to /login (remembering origin). */
export function ProtectedRoute() {
  const { isAuthenticated, isBootstrapping } = useAuth()
  const location = useLocation()

  if (isBootstrapping) {
    return <FullScreenSpinner label="Restoring session…" />
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

/** Requires a specific role on top of authentication. */
export function RoleRoute({ allow }: { allow: UserRole }) {
  const { role, isBootstrapping } = useAuth()

  if (isBootstrapping) {
    return <FullScreenSpinner label="Restoring session…" />
  }
  if (role !== allow) {
    return <Navigate to="/pos" replace />
  }
  return <Outlet />
}
