import { motion } from 'motion/react'
import { Package, Plus, Tag } from 'lucide-react'
import type { ProductListItem } from '../../api/types'
import { money } from '../../lib/format'

function StockBadge({ stock }: { stock: number }) {
  const out = stock <= 0
  const low = stock > 0 && stock <= 5
  const cls = out
    ? 'bg-rose-500/15 text-rose-300'
    : low
      ? 'bg-amber-500/15 text-amber-300'
      : 'bg-emerald-500/15 text-emerald-300'
  return (
    <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${cls}`}>
      {out ? 'Out of stock' : `${stock} in stock`}
    </span>
  )
}

function ProductCard({
  product,
  onAdd,
}: {
  product: ProductListItem
  onAdd: (p: ProductListItem) => void
}) {
  const disabled = product.stock <= 0
  return (
    <motion.div
      layout
      variants={{
        hidden: { opacity: 0, y: 16 },
        visible: { opacity: 1, y: 0 },
      }}
      className="flex flex-col justify-between rounded-2xl border border-white/10 bg-white/5 p-4 transition-colors hover:border-white/20"
    >
      <div>
        <div className="mb-2 flex items-start justify-between gap-2">
          <span className="grid size-10 place-items-center rounded-xl bg-indigo-500/10 text-indigo-300">
            <Package className="size-5" />
          </span>
          <StockBadge stock={product.stock} />
        </div>
        <h3 className="font-semibold leading-tight text-white">
          {product.name}
        </h3>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
          <Tag className="size-3" />
          {product.sku}
          {product.category && (
            <span className="ml-1 rounded bg-white/5 px-1.5 py-0.5 text-slate-400">
              {product.category.name}
            </span>
          )}
        </p>
      </div>

      <div className="mt-4 flex items-center justify-between">
        <span className="text-lg font-bold text-white">
          {money(product.price)}
        </span>
        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          disabled={disabled}
          onClick={() => onAdd(product)}
          className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-500"
        >
          <Plus className="size-4" />
          Add
        </motion.button>
      </div>
    </motion.div>
  )
}

export function ProductGrid({
  products,
  onAdd,
}: {
  products: ProductListItem[]
  onAdd: (p: ProductListItem) => void
}) {
  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: 0.04 } },
      }}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {products.map((p) => (
        <ProductCard key={p.id} product={p} onAdd={onAdd} />
      ))}
    </motion.div>
  )
}
