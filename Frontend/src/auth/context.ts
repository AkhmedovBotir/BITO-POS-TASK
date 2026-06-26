import { createContext } from 'react'
import type { User, UserRole } from '../api/types'

export interface AuthState {
  user: User | null
  role: UserRole | null
  isAuthenticated: boolean
  isBootstrapping: boolean
  login: (email: string, password: string) => Promise<User>
  logout: () => void
}

export const AuthContext = createContext<AuthState | undefined>(undefined)
