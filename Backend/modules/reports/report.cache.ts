import { env } from '../../config/env';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

/**
 * Tiny in-process TTL cache, namespaced by tenant.
 *
 * Chosen over Redis to keep `docker compose up` to two services. The cache is keyed by
 * `tenantId::<paramsKey>` and invalidated per-tenant whenever a new `paid` order lands,
 * so a stale report can never outlive a sale. In a multi-instance deployment this would
 * move to Redis with pub/sub invalidation (noted in DECISIONS.md).
 */
class ReportCache {
  private store = new Map<string, CacheEntry<unknown>>();

  private compositeKey(tenantId: string, paramsKey: string): string {
    return `${tenantId}::${paramsKey}`;
  }

  get<T>(tenantId: string, paramsKey: string): T | undefined {
    const key = this.compositeKey(tenantId, paramsKey);
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  set<T>(tenantId: string, paramsKey: string, value: T, ttlMs = env.reportCacheTtlMs): void {
    this.store.set(this.compositeKey(tenantId, paramsKey), {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  invalidateTenant(tenantId: string): void {
    const prefix = `${tenantId}::`;
    for (const key of this.store.keys()) {
      if (key.startsWith(prefix)) {
        this.store.delete(key);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}

export const reportCache = new ReportCache();
