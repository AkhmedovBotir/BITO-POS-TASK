import { createContext } from 'react'
import type { ProductListItem } from '../api/types'

export interface CartLine {
  product: ProductListItem
  quantity: number
}

export interface CartApi {
  lines: CartLine[]
  count: number
  /** Client-side estimate only — the server re-derives the authoritative total. */
  estimatedTotal: number
  add: (product: ProductListItem, quantity?: number) => void
  setQuantity: (productId: string, quantity: number) => void
  remove: (productId: string) => void
  clear: () => void
}

export const CartContext = createContext<CartApi | undefined>(undefined)
