import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import { AlertCircle, KeyRound, Mail, Store } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { useToast } from '../components/toast/useToast'
import { Spinner } from '../components/ui/Spinner'
import { errorMessage, getValidationDetails } from '../lib/errors'

const DEMO_ACCOUNTS = [
  { label: 'Acme · Cashier', email: 'cashier@acme-coffee.test' },
  { label: 'Acme · Admin', email: 'admin@acme-coffee.test' },
  { label: 'Globex · Cashier', email: 'cashier@globex-mart.test' },
  { label: 'Globex · Admin', email: 'admin@globex-mart.test' },
]
const DEMO_PASSWORD = 'Password123!'

export function LoginPage() {
  const { login, isAuthenticated, isBootstrapping } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const from =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname ?? '/pos'

  if (!isBootstrapping && isAuthenticated) {
    return <Navigate to="/pos" replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setFormError(null)
    setFieldErrors({})
    try {
      const user = await login(email.trim(), password)
      toast.success(`Welcome, ${user.name}`)
      navigate(from, { replace: true })
    } catch (err) {
      const validation = getValidationDetails(err)
      if (validation) {
        setFieldErrors(validation.fieldErrors)
        if (validation.formErrors.length) {
          setFormError(validation.formErrors.join(', '))
        }
      } else {
        // 401 -> "Invalid credentials" (don't reveal which field)
        setFormError(errorMessage(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const fillDemo = (demoEmail: string) => {
    setEmail(demoEmail)
    setPassword(DEMO_PASSWORD)
    setFieldErrors({})
    setFormError(null)
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-0 size-96 rounded-full bg-purple-600/10 blur-3xl" />

      <motion.div
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="relative w-full max-w-md"
      >
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 shadow-lg shadow-indigo-600/30">
            <Store className="size-7 text-white" />
          </span>
          <h1 className="text-2xl font-bold text-white">BITO POS</h1>
          <p className="mt-1 text-sm text-slate-400">
            Sign in to your tenant workspace
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur"
          noValidate
        >
          <Field
            id="email"
            label="Email"
            icon={Mail}
            type="email"
            value={email}
            onChange={setEmail}
            placeholder="you@business.test"
            autoComplete="username"
            errors={fieldErrors.email}
            disabled={submitting}
          />
          <Field
            id="password"
            label="Password"
            icon={KeyRound}
            type="password"
            value={password}
            onChange={setPassword}
            placeholder="••••••••"
            autoComplete="current-password"
            errors={fieldErrors.password}
            disabled={submitting}
          />

          {formError && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="flex items-center gap-2 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-300"
            >
              <AlertCircle className="size-4 shrink-0" />
              {formError}
            </motion.div>
          )}

          <motion.button
            type="submit"
            disabled={submitting}
            whileTap={{ scale: 0.98 }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white shadow-lg shadow-indigo-600/30 transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting && <Spinner className="size-4" />}
            {submitting ? 'Signing in…' : 'Sign in'}
          </motion.button>
        </form>

        <div className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="mb-3 text-xs font-medium uppercase tracking-wider text-slate-500">
            Demo accounts · password {DEMO_PASSWORD}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => fillDemo(acc.email)}
                className="rounded-lg border border-white/10 px-3 py-2 text-left text-xs text-slate-300 transition-colors hover:border-indigo-400/40 hover:bg-indigo-500/10 hover:text-indigo-200"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  )
}

function Field({
  id,
  label,
  icon: Icon,
  type,
  value,
  onChange,
  placeholder,
  autoComplete,
  errors,
  disabled,
}: {
  id: string
  label: string
  icon: typeof Mail
  type: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoComplete?: string
  errors?: string[]
  disabled?: boolean
}) {
  const hasError = Boolean(errors?.length)
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-300">
        {label}
      </label>
      <div className="relative">
        <Icon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={hasError}
          className={[
            'w-full rounded-xl border bg-slate-950/50 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-600 outline-none transition-colors',
            hasError
              ? 'border-rose-400/50 focus:border-rose-400'
              : 'border-white/10 focus:border-indigo-400',
          ].join(' ')}
        />
      </div>
      {hasError && (
        <p className="mt-1 text-xs text-rose-400">{errors?.[0]}</p>
      )}
    </div>
  )
}
