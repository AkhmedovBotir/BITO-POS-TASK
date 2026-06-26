import { Types } from 'mongoose';
import { Order } from '../orders/order.model';
import { reportCache } from './report.cache';

export interface SalesReportParams {
  tenantId: string;
  from?: Date;
  to?: Date;
}

export interface TopProduct {
  productId: string;
  name: string;
  sku: string;
  quantitySold: number;
  revenue: number;
}

export interface SalesReport {
  range: { from: string | null; to: string | null };
  totals: { revenue: number; margin: number; orders: number };
  topProducts: TopProduct[];
  cached: boolean;
  generatedAt: string;
}

function paramsKey(from?: Date, to?: Date): string {
  return `sales:${from ? from.toISOString() : '-'}:${to ? to.toISOString() : '-'}`;
}

/**
 * Admin sales report — the PRIVILEGED number lives here.
 *
 * A SINGLE aggregation pipeline over `paid` orders computes, via `$facet`:
 *   - top products by quantity sold (+ their revenue)
 *   - grand total revenue
 *   - total margin = Σ (unitPrice − unitCost) * quantity
 *   - paid order count
 *
 * Margin is only ever derived in this admin-only path; no cashier endpoint touches it.
 * Results are cached per-tenant and invalidated when a new paid order lands.
 */
export async function getSalesReport(params: SalesReportParams): Promise<SalesReport> {
  const { tenantId, from, to } = params;

  const key = paramsKey(from, to);
  const cached = reportCache.get<SalesReport>(tenantId, key);
  if (cached) {
    return { ...cached, cached: true };
  }

  const match: Record<string, unknown> = {
    tenantId: new Types.ObjectId(tenantId),
    status: 'paid',
  };
  if (from || to) {
    const paidAt: Record<string, Date> = {};
    if (from) paidAt.$gte = from;
    if (to) paidAt.$lte = to;
    match.paidAt = paidAt;
  }

  const pipeline = [
    { $match: match },
    {
      $facet: {
        totals: [
          { $unwind: '$items' },
          {
            $group: {
              _id: null,
              revenue: { $sum: '$items.lineTotal' },
              margin: {
                $sum: {
                  $multiply: [
                    { $subtract: ['$items.unitPrice', '$items.unitCost'] },
                    '$items.quantity',
                  ],
                },
              },
            },
          },
        ],
        orderCount: [{ $count: 'count' }],
        topProducts: [
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.productId',
              name: { $first: '$items.name' },
              sku: { $first: '$items.sku' },
              quantitySold: { $sum: '$items.quantity' },
              revenue: { $sum: '$items.lineTotal' },
            },
          },
          { $sort: { quantitySold: -1 as const } },
          { $limit: 10 },
        ],
      },
    },
  ];

  type AggResult = {
    totals: Array<{ revenue: number; margin: number }>;
    orderCount: Array<{ count: number }>;
    topProducts: Array<{
      _id: Types.ObjectId;
      name: string;
      sku: string;
      quantitySold: number;
      revenue: number;
    }>;
  };

  const [agg] = (await Order.aggregate(pipeline)) as AggResult[];

  const report: SalesReport = {
    range: { from: from ? from.toISOString() : null, to: to ? to.toISOString() : null },
    totals: {
      revenue: agg?.totals[0]?.revenue ?? 0,
      margin: agg?.totals[0]?.margin ?? 0,
      orders: agg?.orderCount[0]?.count ?? 0,
    },
    topProducts: (agg?.topProducts ?? []).map((p) => ({
      productId: p._id.toString(),
      name: p.name,
      sku: p.sku,
      quantitySold: p.quantitySold,
      revenue: p.revenue,
    })),
    cached: false,
    generatedAt: new Date().toISOString(),
  };

  reportCache.set(tenantId, key, report);
  return report;
}
