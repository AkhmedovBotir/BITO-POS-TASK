import { ApiError } from '../api/client'
import type {
  InsufficientStockDetails,
  ValidationDetails,
} from '../api/types'

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError
}

export function errorMessage(e: unknown): string {
  if (isApiError(e)) return e.message
  if (e instanceof Error) return e.message
  return 'Something went wrong'
}

/** Pull Zod-style field errors out of a 400 BAD_REQUEST response. */
export function getValidationDetails(e: unknown): ValidationDetails | null {
  if (!isApiError(e) || e.code !== 'BAD_REQUEST') return null
  const d = e.details
  if (d && typeof d === 'object' && 'fieldErrors' in d) {
    return d as ValidationDetails
  }
  return null
}

/** Pull the offending cart line out of a 409 CONFLICT (insufficient stock). */
export function getInsufficientStock(
  e: unknown,
): InsufficientStockDetails | null {
  if (!isApiError(e) || e.code !== 'CONFLICT') return null
  const d = e.details
  if (
    d &&
    typeof d === 'object' &&
    'productId' in d &&
    'available' in d &&
    'requested' in d
  ) {
    return d as InsufficientStockDetails
  }
  return null
}
