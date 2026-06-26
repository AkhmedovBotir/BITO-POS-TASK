import { http } from './client'
import type {
  HealthResponse,
  LoginResponse,
  MeResponse,
  Order,
  Paginated,
  PlaceOrderRequest,
  ProductListItem,
  SalesReport,
} from './types'

export async function getHealth(): Promise<HealthResponse> {
  const { data } = await http.get<HealthResponse>('/health')
  return data
}

export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const { data } = await http.post<LoginResponse>('/api/auth/login', {
    email,
    password,
  })
  return data
}

export async function getMe(): Promise<MeResponse> {
  const { data } = await http.get<MeResponse>('/api/auth/me')
  return data
}

export interface ProductQuery {
  search?: string
  page?: number
  limit?: number
}

export async function getProducts(
  query: ProductQuery = {},
): Promise<Paginated<ProductListItem>> {
  const { data } = await http.get<Paginated<ProductListItem>>('/api/products', {
    params: {
      search: query.search || undefined,
      page: query.page ?? 1,
      limit: query.limit ?? 20,
    },
  })
  return data
}

export async function placeOrder(body: PlaceOrderRequest): Promise<Order> {
  const { data } = await http.post<Order>('/api/orders', body)
  return data
}

export async function getOrder(id: string): Promise<Order> {
  const { data } = await http.get<Order>(`/api/orders/${id}`)
  return data
}

export interface SalesReportQuery {
  from?: string
  to?: string
}

export async function getSalesReport(
  query: SalesReportQuery = {},
): Promise<SalesReport> {
  const { data } = await http.get<SalesReport>('/api/reports/sales', {
    params: {
      from: query.from || undefined,
      to: query.to || undefined,
    },
  })
  return data
}
