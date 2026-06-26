import { useCallback, useMemo, useState } from 'react'
import type { ProductListItem } from '../api/types'
import { CartContext, type CartApi, type CartLine } from './context'

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([])

  const add = useCallback((product: ProductListItem, quantity = 1) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.product.id === product.id)
      if (existing) {
        return prev.map((l) =>
          l.product.id === product.id
            ? { ...l, quantity: l.quantity + quantity }
            : l,
        )
      }
      return [...prev, { product, quantity }]
    })
  }, [])

  const setQuantity = useCallback((productId: string, quantity: number) => {
    setLines((prev) => {
      if (quantity <= 0) {
        return prev.filter((l) => l.product.id !== productId)
      }
      return prev.map((l) =>
        l.product.id === productId ? { ...l, quantity } : l,
      )
    })
  }, [])

  const remove = useCallback((productId: string) => {
    setLines((prev) => prev.filter((l) => l.product.id !== productId))
  }, [])

  const clear = useCallback(() => setLines([]), [])

  const value = useMemo<CartApi>(() => {
    const count = lines.reduce((sum, l) => sum + l.quantity, 0)
    const estimatedTotal = lines.reduce(
      (sum, l) => sum + l.product.price * l.quantity,
      0,
    )
    return { lines, count, estimatedTotal, add, setQuantity, remove, clear }
  }, [lines, add, setQuantity, remove, clear])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
