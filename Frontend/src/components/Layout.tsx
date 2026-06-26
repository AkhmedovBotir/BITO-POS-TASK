import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { BarChart3, LogOut, ScanLine, Store } from 'lucide-react'
import { useAuth } from '../auth/useAuth'

function NavItem({
  to,
  icon: Icon,
  label,
}: {
  to: string
  icon: typeof Store
  label: string
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        [
          'flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
          isActive
            ? 'bg-indigo-500/15 text-indigo-300'
            : 'text-slate-400 hover:bg-white/5 hover:text-slate-200',
        ].join(' ')
      }
    >
      <Icon className="size-4" />
      {label}
    </NavLink>
  )
}

export function Layout() {
  const { user, role, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-600/30">
                <Store className="size-5 text-white" />
              </span>
              <div className="leading-tight">
                <p className="text-sm font-bold text-white">BITO</p>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                  POS
                </p>
              </div>
            </div>

            <nav className="hidden items-center gap-1 sm:flex">
              <NavItem to="/pos" icon={ScanLine} label="Sell" />
              {role === 'admin' && (
                <NavItem to="/reports" icon={BarChart3} label="Reports" />
              )}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-medium text-white">
                {user?.name ?? 'User'}
              </p>
              <p className="text-xs capitalize text-slate-500">{role}</p>
            </div>
            <span className="grid size-9 place-items-center rounded-full bg-white/5 text-sm font-semibold text-indigo-300 ring-1 ring-white/10">
              {(user?.name ?? '?').charAt(0).toUpperCase()}
            </span>
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={handleLogout}
              className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300"
            >
              <LogOut className="size-4" />
              <span className="hidden sm:inline">Logout</span>
            </motion.button>
          </div>
        </div>

        {/* mobile nav */}
        <nav className="flex items-center gap-1 border-t border-white/10 px-4 py-2 sm:hidden">
          <NavItem to="/pos" icon={ScanLine} label="Sell" />
          {role === 'admin' && (
            <NavItem to="/reports" icon={BarChart3} label="Reports" />
          )}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>
    </div>
  )
}
