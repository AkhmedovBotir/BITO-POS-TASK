import { AnimatePresence, motion } from 'motion/react'
import {
  AlertTriangle,
  Minus,
  Plus,
  ShoppingCart,
  Trash2,
} from 'lucide-react'
import { useCart } from '../../cart/useCart'
import { money } from '../../lib/format'
import { Spinner } from '../ui/Spinner'

export function CartPanel({
  onCheckout,
  placing,
  conflictProductId,
}: {
  onCheckout: () => void
  placing: boolean
  conflictProductId: string | null
}) {
  const { lines, count, estimatedTotal, setQuantity, remove } = useCart()

  return (
    <div className="flex h-full flex-col rounded-2xl border border-white/10 bg-white/5">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div className="flex items-center gap-2">
          <ShoppingCart className="size-5 text-indigo-300" />
          <h2 className="font-semibold text-white">Cart</h2>
        </div>
        <span className="rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-sm font-medium text-indigo-300">
          {count} item{count === 1 ? '' : 's'}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-2">
        {lines.length === 0 ? (
          <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-4 text-center text-sm text-slate-500">
            <ShoppingCart className="size-8 text-slate-700" />
            Cart is empty. Tap a product to add it.
          </div>
        ) : (
          <ul className="space-y-1">
            <AnimatePresence initial={false}>
              {lines.map((line) => {
                const conflict = conflictProductId === line.product.id
                return (
                  <motion.li
                    key={line.product.id}
                    layout
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className={[
                      'rounded-xl p-2 transition-colors',
                      conflict
                        ? 'bg-rose-500/10 ring-1 ring-rose-400/40'
                        : 'hover:bg-white/5',
                    ].join(' ')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {line.product.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {money(line.product.price)} · {line.product.sku}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => remove(line.product.id)}
                        className="shrink-0 rounded-md p-1 text-slate-500 transition-colors hover:bg-rose-500/10 hover:text-rose-400"
                        aria-label={`Remove ${line.product.name}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between">
                      <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950/50 p-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity(line.product.id, line.quantity - 1)
                          }
                          className="grid size-7 place-items-center rounded-md text-slate-300 transition-colors hover:bg-white/10"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="size-3.5" />
                        </button>
                        <input
                          type="number"
                          min={1}
                          value={line.quantity}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10)
                            setQuantity(
                              line.product.id,
                              Number.isNaN(n) ? 1 : n,
                            )
                          }}
                          className="w-10 bg-transparent text-center text-sm font-medium text-white outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setQuantity(line.product.id, line.quantity + 1)
                          }
                          className="grid size-7 place-items-center rounded-md text-slate-300 transition-colors hover:bg-white/10"
                          aria-label="Increase quantity"
                        >
                          <Plus className="size-3.5" />
                        </button>
                      </div>
                      <span className="text-sm font-semibold text-white">
                        {money(line.product.price * line.quantity)}
                      </span>
                    </div>

                    {conflict && (
                      <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-300">
                        <AlertTriangle className="size-3.5" />
                        Not enough stock for this line
                      </p>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-sm text-slate-400">Estimated total</span>
          <span className="text-xl font-bold text-white">
            {money(estimatedTotal)}
          </span>
        </div>
        <p className="mb-3 text-[11px] leading-snug text-slate-500">
          Final price &amp; stock are verified by the server on checkout.
        </p>
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={lines.length === 0 || placing}
          onClick={onCheckout}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white shadow-lg shadow-indigo-600/30 transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {placing && <Spinner className="size-4" />}
          {placing ? 'Placing order…' : 'Place order'}
        </motion.button>
      </div>
    </div>
  )
}
