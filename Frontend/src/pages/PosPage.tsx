import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  PackageSearch,
  Search,
  ServerCrash,
} from 'lucide-react'
import * as api from '../api/endpoints'
import type { Pagination, ProductListItem } from '../api/types'
import { useCart } from '../cart/useCart'
import { useToast } from '../components/toast/useToast'
import { ProductGrid } from '../components/pos/ProductGrid'
import { CartPanel } from '../components/pos/CartPanel'
import { Spinner } from '../components/ui/Spinner'
import { useDebounced } from '../lib/useDebounced'
import { errorMessage, getInsufficientStock, isApiError } from '../lib/errors'

const LIMIT = 12

export function PosPage() {
  const cart = useCart()
  const toast = useToast()
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const debouncedSearch = useDebounced(search, 350)
  const [page, setPage] = useState(1)

  const [products, setProducts] = useState<ProductListItem[]>([])
  const [pagination, setPagination] = useState<Pagination | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [placing, setPlacing] = useState(false)
  const [conflictProductId, setConflictProductId] = useState<string | null>(
    null,
  )

  // Reset to page 1 whenever the search term changes.
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const res = await api.getProducts({
        search: debouncedSearch,
        page,
        limit: LIMIT,
      })
      setProducts(res.data)
      setPagination(res.pagination)
    } catch (err) {
      setProducts([])
      setPagination(null)
      setLoadError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, page])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const handleAdd = (product: ProductListItem) => {
    setConflictProductId(null)
    cart.add(product)
    toast.success(`Added ${product.name}`)
  }

  const handleCheckout = async () => {
    if (cart.lines.length === 0) return
    setPlacing(true)
    setConflictProductId(null)
    try {
      // Trust only productId + quantity; the server re-derives price & stock.
      const order = await api.placeOrder({
        items: cart.lines.map((l) => ({
          productId: l.product.id,
          quantity: l.quantity,
        })),
      })
      toast.success('Order created', 'Waiting for payment confirmation…')
      cart.clear()
      navigate(`/receipt/${order._id}`)
    } catch (err) {
      const stock = getInsufficientStock(err)
      if (stock) {
        setConflictProductId(stock.productId)
        toast.error(
          'Insufficient stock',
          `${stock.name}: requested ${stock.requested}, only ${stock.available} available.`,
        )
      } else if (isApiError(err) && err.code === 'UNPROCESSABLE') {
        toast.error('Invalid product', err.message)
      } else {
        toast.error('Checkout failed', errorMessage(err))
      }
    } finally {
      setPlacing(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="min-w-0">
        <div className="mb-5">
          <h1 className="text-2xl font-bold text-white">Catalog</h1>
          <p className="text-sm text-slate-400">
            Search products and build the cart.
          </p>
        </div>

        <div className="relative mb-5">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or SKU…"
            className="w-full rounded-xl border border-white/10 bg-white/5 py-3 pl-10 pr-10 text-sm text-white placeholder:text-slate-600 outline-none transition-colors focus:border-indigo-400"
          />
          {loading && (
            <Spinner className="absolute right-3 top-1/2 size-4 -translate-y-1/2 text-indigo-400" />
          )}
        </div>

        {loadError ? (
          <ErrorState message={loadError} onRetry={loadProducts} />
        ) : loading && products.length === 0 ? (
          <div className="grid place-items-center py-20 text-slate-500">
            <Spinner className="size-6 text-indigo-400" />
          </div>
        ) : products.length === 0 ? (
          <EmptyState search={debouncedSearch} />
        ) : (
          <>
            <ProductGrid products={products} onAdd={handleAdd} />
            {pagination && pagination.pages > 1 && (
              <PaginationBar
                pagination={pagination}
                onPrev={() => setPage((p) => Math.max(1, p - 1))}
                onNext={() =>
                  setPage((p) => Math.min(pagination.pages, p + 1))
                }
              />
            )}
          </>
        )}
      </section>

      <aside className="lg:sticky lg:top-24 lg:h-[calc(100vh-8rem)]">
        <CartPanel
          onCheckout={handleCheckout}
          placing={placing}
          conflictProductId={conflictProductId}
        />
      </aside>
    </div>
  )
}

function PaginationBar({
  pagination,
  onPrev,
  onNext,
}: {
  pagination: Pagination
  onPrev: () => void
  onNext: () => void
}) {
  return (
    <div className="mt-6 flex items-center justify-between">
      <p className="text-sm text-slate-500">
        Page {pagination.page} of {pagination.pages} · {pagination.total} total
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onPrev}
          disabled={pagination.page <= 1}
          className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
          Prev
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={pagination.page >= pagination.pages}
          className="flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-sm text-slate-300 transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  )
}

function EmptyState({ search }: { search: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 py-20 text-center">
      <PackageSearch className="size-10 text-slate-700" />
      <p className="text-slate-400">
        {search
          ? `No products match “${search}”.`
          : 'No products in the catalog yet.'}
      </p>
    </div>
  )
}

function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-rose-400/20 bg-rose-500/5 py-20 text-center">
      <ServerCrash className="size-10 text-rose-400/70" />
      <p className="max-w-sm text-slate-300">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-indigo-500"
      >
        Retry
      </button>
    </div>
  )
}
