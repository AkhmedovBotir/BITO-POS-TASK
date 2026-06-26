import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { motion } from 'motion/react'
import {
  BarChart3,
  CalendarRange,
  Crown,
  DatabaseZap,
  Percent,
  ReceiptText,
  ServerCrash,
  TrendingUp,
} from 'lucide-react'
import * as api from '../api/endpoints'
import type { SalesReport } from '../api/types'
import { dateTime, money } from '../lib/format'
import { errorMessage } from '../lib/errors'
import { Spinner } from '../components/ui/Spinner'

export function ReportsPage() {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [report, setReport] = useState<SalesReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(
    async (range?: { from?: string; to?: string }) => {
      setLoading(true)
      setError(null)
      try {
        const data = await api.getSalesReport({
          from: range?.from || undefined,
          to: range?.to || undefined,
        })
        setReport(data)
      } catch (err) {
        setReport(null)
        setError(errorMessage(err))
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    void load()
  }, [load])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void load({ from, to })
  }

  const maxQty =
    report?.topProducts.reduce((m, p) => Math.max(m, p.quantitySold), 0) ?? 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
            <BarChart3 className="size-6 text-indigo-300" />
            Sales report
          </h1>
          <p className="text-sm text-slate-400">
            Admin-only · current tenant · includes profit margin.
          </p>
        </div>
        {report?.cached && (
          <span className="flex items-center gap-1.5 rounded-full bg-sky-500/15 px-3 py-1 text-xs font-medium text-sky-300">
            <DatabaseZap className="size-3.5" />
            Served from cache
          </span>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-white/10 bg-white/5 p-4"
      >
        <DateField id="from" label="From" value={from} onChange={setFrom} />
        <DateField id="to" label="To" value={to} onChange={setTo} />
        <button
          type="submit"
          disabled={loading}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500 disabled:opacity-60"
        >
          {loading ? <Spinner className="size-4" /> : <CalendarRange className="size-4" />}
          Apply range
        </button>
        {(from || to) && (
          <button
            type="button"
            onClick={() => {
              setFrom('')
              setTo('')
              void load()
            }}
            className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 transition-colors hover:bg-white/5"
          >
            Clear
          </button>
        )}
      </form>

      {error ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/5 py-16 text-center">
          <ServerCrash className="size-10 text-rose-400/70" />
          <p className="text-slate-300">{error}</p>
          <button
            type="button"
            onClick={() => load({ from, to })}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Retry
          </button>
        </div>
      ) : loading && !report ? (
        <div className="grid place-items-center py-20">
          <Spinner className="size-7 text-indigo-400" />
        </div>
      ) : report ? (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              icon={TrendingUp}
              label="Revenue"
              value={money(report.totals.revenue)}
              accent="text-emerald-300"
              delay={0}
            />
            <StatCard
              icon={Percent}
              label="Margin"
              value={money(report.totals.margin)}
              accent="text-indigo-300"
              delay={0.05}
            />
            <StatCard
              icon={ReceiptText}
              label="Paid orders"
              value={String(report.totals.orders)}
              accent="text-sky-300"
              delay={0.1}
            />
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5">
            <div className="flex items-center gap-2 border-b border-white/10 px-5 py-4">
              <Crown className="size-5 text-amber-300" />
              <h2 className="font-semibold text-white">Top products</h2>
            </div>
            {report.topProducts.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-slate-500">
                No paid orders in this range.
              </p>
            ) : (
              <ul className="divide-y divide-white/5">
                {report.topProducts.map((p, i) => (
                  <motion.li
                    key={p.productId}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className="px-5 py-3"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-white/5 text-xs font-semibold text-slate-400">
                          {i + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-white">
                            {p.name}
                          </p>
                          <p className="text-xs text-slate-500">{p.sku}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-white">
                          {money(p.revenue)}
                        </p>
                        <p className="text-xs text-slate-500">
                          {p.quantitySold} sold
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/5">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{
                          width: maxQty
                            ? `${(p.quantitySold / maxQty) * 100}%`
                            : '0%',
                        }}
                        transition={{ duration: 0.6, delay: i * 0.04 }}
                        className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-purple-500"
                      />
                    </div>
                  </motion.li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-center text-xs text-slate-600">
            Range {report.range.from ? dateTime(report.range.from) : 'all time'}{' '}
            – {report.range.to ? dateTime(report.range.to) : 'now'} · generated{' '}
            {dateTime(report.generatedAt)}
          </p>
        </>
      ) : null}
    </div>
  )
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
  delay,
}: {
  icon: typeof TrendingUp
  label: string
  value: string
  accent: string
  delay: number
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="rounded-2xl border border-white/10 bg-white/5 p-5"
    >
      <div className="flex items-center gap-2 text-sm text-slate-400">
        <Icon className={`size-4 ${accent}`} />
        {label}
      </div>
      <p className="mt-2 text-3xl font-bold text-white">{value}</p>
    </motion.div>
  )
}

function DateField({
  id,
  label,
  value,
  onChange,
}: {
  id: string
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1 block text-xs font-medium text-slate-400"
      >
        {label}
      </label>
      <input
        id={id}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-xl border border-white/10 bg-slate-950/50 px-3 py-2 text-sm text-white outline-none transition-colors focus:border-indigo-400 [color-scheme:dark]"
      />
    </div>
  )
}
