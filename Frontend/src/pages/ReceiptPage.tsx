import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Hourglass,
  Receipt as ReceiptIcon,
  ServerCrash,
  XCircle,
} from 'lucide-react'
import * as api from '../api/endpoints'
import type { Order, OrderStatus } from '../api/types'
import { dateTime, money } from '../lib/format'
import { errorMessage } from '../lib/errors'
import { Spinner } from '../components/ui/Spinner'

const POLL_INTERVAL_MS = 1500
const POLL_TIMEOUT_MS = 60_000

const STATUS_META: Record<
  OrderStatus,
  { label: string; icon: typeof Clock; cls: string }
> = {
  pending_payment: {
    label: 'Pending payment',
    icon: Hourglass,
    cls: 'bg-amber-500/15 text-amber-300 ring-amber-400/30',
  },
  paid: {
    label: 'Paid',
    icon: CheckCircle2,
    cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/30',
  },
  cancelled: {
    label: 'Cancelled',
    icon: XCircle,
    cls: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
  },
}

export function ReceiptPage() {
  const { id = '' } = useParams<{ id: string }>()

  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pollingTimedOut, setPollingTimedOut] = useState(false)
  const [pollNonce, setPollNonce] = useState(0)

  const fetchOrder = useCallback(async () => {
    try {
      const data = await api.getOrder(id)
      setOrder(data)
      setError(null)
      return data
    } catch (err) {
      setError(errorMessage(err))
      return null
    } finally {
      setLoading(false)
    }
  }, [id])

  // Poll while the order is still awaiting the payment webhook.
  // `pollNonce` lets the user resume polling after a timeout.
  useEffect(() => {
    const startedAt = Date.now()
    let active = true
    let timer: number | undefined

    setPollingTimedOut(false)

    const tick = async () => {
      if (!active) return
      const data = await fetchOrder()
      if (!active) return

      const settled =
        data && (data.status === 'paid' || data.status === 'cancelled')
      if (settled) return

      if (Date.now() - startedAt >= POLL_TIMEOUT_MS) {
        setPollingTimedOut(true)
        return
      }
      timer = window.setTimeout(tick, POLL_INTERVAL_MS)
    }

    void tick()
    return () => {
      active = false
      if (timer) window.clearTimeout(timer)
    }
  }, [fetchOrder, pollNonce])

  const retryPolling = () => setPollNonce((n) => n + 1)

  if (loading && !order) {
    return (
      <div className="grid place-items-center py-24">
        <Spinner className="size-8 text-indigo-400" />
      </div>
    )
  }

  if (error && !order) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
        <ServerCrash className="size-12 text-rose-400/70" />
        <h1 className="text-xl font-semibold text-white">
          Couldn’t load receipt
        </h1>
        <p className="text-slate-400">{error}</p>
        <BackLink />
      </div>
    )
  }

  if (!order) return null

  const meta = STATUS_META[order.status]
  const StatusIcon = meta.icon
  const isPending = order.status === 'pending_payment'

  return (
    <div className="mx-auto max-w-2xl">
      <BackLink />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="mt-4 overflow-hidden rounded-2xl border border-white/10 bg-white/5"
      >
        <div className="flex items-center justify-between gap-3 border-b border-white/10 p-5">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300">
              <ReceiptIcon className="size-6" />
            </span>
            <div>
              <h1 className="font-semibold text-white">Receipt</h1>
              <p className="font-mono text-xs text-slate-500">#{order._id}</p>
            </div>
          </div>
          <span
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ring-1 ${meta.cls}`}
          >
            <StatusIcon
              className={`size-4 ${isPending ? 'animate-pulse' : ''}`}
            />
            {meta.label}
          </span>
        </div>

        {isPending && (
          <div className="flex items-center gap-3 border-b border-white/10 bg-amber-500/5 px-5 py-3 text-sm text-amber-200">
            {pollingTimedOut ? (
              <>
                <Clock className="size-4 shrink-0" />
                <span className="flex-1">
                  Still awaiting the payment provider. You can keep waiting.
                </span>
                <button
                  type="button"
                  onClick={retryPolling}
                  className="rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-100 transition-colors hover:bg-amber-500/30"
                >
                  Resume
                </button>
              </>
            ) : (
              <>
                <Spinner className="size-4 shrink-0" />
                Waiting for payment confirmation…
              </>
            )}
          </div>
        )}

        <ul className="divide-y divide-white/5 px-5">
          {order.items.map((item) => (
            <li
              key={item.productId}
              className="flex items-center justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-white">{item.name}</p>
                <p className="text-xs text-slate-500">
                  {item.sku} · {money(item.unitPrice)} × {item.quantity}
                </p>
              </div>
              <span className="font-semibold text-white">
                {money(item.lineTotal)}
              </span>
            </li>
          ))}
        </ul>

        <div className="border-t border-white/10 p-5">
          <div className="flex items-center justify-between text-lg">
            <span className="font-medium text-slate-300">Total</span>
            <span className="font-bold text-white">{money(order.total)}</span>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-y-1 text-xs text-slate-500">
            <dt>Created</dt>
            <dd className="text-right text-slate-400">
              {dateTime(order.createdAt)}
            </dd>
            {order.paidAt && (
              <>
                <dt>Paid</dt>
                <dd className="text-right text-slate-400">
                  {dateTime(order.paidAt)}
                </dd>
              </>
            )}
            {order.paymentEventId && (
              <>
                <dt>Payment event</dt>
                <dd className="text-right font-mono text-slate-400">
                  {order.paymentEventId}
                </dd>
              </>
            )}
          </dl>
        </div>
      </motion.div>

      <div className="mt-6 flex justify-center">
        <Link
          to="/pos"
          className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-500"
        >
          New sale
        </Link>
      </div>
    </div>
  )
}

function BackLink() {
  return (
    <Link
      to="/pos"
      className="inline-flex items-center gap-1.5 text-sm text-slate-400 transition-colors hover:text-slate-200"
    >
      <ArrowLeft className="size-4" />
      Back to catalog
    </Link>
  )
}
