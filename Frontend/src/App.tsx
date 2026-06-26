import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { ToastProvider } from './components/toast/ToastProvider'
import { AuthProvider } from './auth/AuthProvider'
import { CartProvider } from './cart/CartProvider'
import { Layout } from './components/Layout'
import { ProtectedRoute, RoleRoute } from './routes/guards'
import { LoginPage } from './pages/LoginPage'
import { PosPage } from './pages/PosPage'
import { ReceiptPage } from './pages/ReceiptPage'
import { ReportsPage } from './pages/ReportsPage'

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 text-center text-slate-400">
      <Compass className="size-12 text-indigo-400" />
      <h1 className="text-2xl font-bold text-white">Page not found</h1>
      <Link
        to="/pos"
        className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
      >
        Go to catalog
      </Link>
    </div>
  )
}

function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <Routes>
              <Route path="/login" element={<LoginPage />} />

              <Route element={<ProtectedRoute />}>
                <Route element={<Layout />}>
                  <Route index element={<Navigate to="/pos" replace />} />
                  <Route path="pos" element={<PosPage />} />
                  <Route path="receipt/:id" element={<ReceiptPage />} />

                  <Route element={<RoleRoute allow="admin" />}>
                    <Route path="reports" element={<ReportsPage />} />
                  </Route>
                </Route>
              </Route>

              <Route path="*" element={<NotFound />} />
            </Routes>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}

export default App
