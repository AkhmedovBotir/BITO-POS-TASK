// Types mirror the BITO POS API contract exactly.

export type UserRole = 'admin' | 'cashier'
export type OrderStatus = 'pending_payment' | 'paid' | 'cancelled'

export interface ApiErrorBody {
  error: {
    code: string
    message: string
    details?: unknown
  }
}

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  tenantId: string
}

export interface LoginResponse {
  token: string
  user: User
}

export interface AuthIdentity {
  userId: string
  tenantId: string
  role: UserRole
}

export interface MeResponse {
  auth: AuthIdentity
}

export interface ProductCategory {
  id: string
  name: string
}

export interface ProductListItem {
  id: string
  sku: string
  name: string
  price: number
  stock: number
  category: ProductCategory | null
}

export interface Pagination {
  page: number
  limit: number
  total: number
  pages: number
}

export interface Paginated<T> {
  data: T[]
  pagination: Pagination
}

export interface OrderItem {
  productId: string
  sku: string
  name: string
  quantity: number
  unitPrice: number
  lineTotal: number
}

export interface Order {
  _id: string
  tenantId: string
  cashierId: string
  status: OrderStatus
  items: OrderItem[]
  total: number
  paidAt?: string
  paymentEventId?: string
  createdAt: string
  updatedAt: string
}

export interface PlaceOrderRequest {
  items: Array<{ productId: string; quantity: number }>
}

export interface SalesReportTopProduct {
  productId: string
  name: string
  sku: string
  quantitySold: number
  revenue: number
}

export interface SalesReport {
  range: { from: string | null; to: string | null }
  totals: { revenue: number; margin: number; orders: number }
  topProducts: SalesReportTopProduct[]
  cached: boolean
  generatedAt: string
}

export interface HealthResponse {
  status: string
  uptime: number
}

// Structured details for the 409 "Insufficient stock" conflict.
export interface InsufficientStockDetails {
  productId: string
  name: string
  requested: number
  available: number
}

// Zod flatten() shape for 400 validation errors.
export interface ValidationDetails {
  formErrors: string[]
  fieldErrors: Record<string, string[] | undefined>
}
