import { Types } from 'mongoose';
import { Product } from './product.model';

export interface ProductListItem {
  id: string;
  sku: string;
  name: string;
  price: number;
  stock: number;
  category: { id: string; name: string } | null;
}

export interface SearchParams {
  tenantId: string;
  search?: string;
  page: number;
  limit: number;
}

export interface SearchResult {
  data: ProductListItem[];
  pagination: { page: number; limit: number; total: number; pages: number };
}

/**
 * Catalog search — the READ PATH.
 *
 * N+1 fix: the naive shell ran one query per product to resolve its category name.
 * Here a SINGLE aggregation pipeline does the filtering, the category `$lookup`, the
 * pagination, and the total count via `$facet`. costPrice is never projected, so the
 * margin boundary holds at the data layer for this cashier-reachable endpoint.
 */
export async function searchProducts(params: SearchParams): Promise<SearchResult> {
  const { tenantId, search, page, limit } = params;
  const tenantObjectId = new Types.ObjectId(tenantId);

  const match: Record<string, unknown> = { tenantId: tenantObjectId };
  if (search && search.trim().length > 0) {
    // Prefix-friendly, case-insensitive match on name or sku.
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    match.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { sku: { $regex: safe, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;

  const pipeline = [
    { $match: match },
    { $sort: { name: 1 as const } },
    {
      $facet: {
        data: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: 'categories',
              localField: 'categoryId',
              foreignField: '_id',
              as: 'category',
            },
          },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          {
            // Explicit projection — costPrice / stockVersion are intentionally omitted.
            $project: {
              _id: 1,
              sku: 1,
              name: 1,
              price: 1,
              stock: 1,
              'category._id': 1,
              'category.name': 1,
            },
          },
        ],
        totalCount: [{ $count: 'count' }],
      },
    },
  ];

  type AggRow = {
    data: Array<{
      _id: Types.ObjectId;
      sku: string;
      name: string;
      price: number;
      stock: number;
      category?: { _id: Types.ObjectId; name: string };
    }>;
    totalCount: Array<{ count: number }>;
  };

  const [result] = (await Product.aggregate(pipeline)) as AggRow[];
  const total = result?.totalCount[0]?.count ?? 0;

  const data: ProductListItem[] = (result?.data ?? []).map((p) => ({
    id: p._id.toString(),
    sku: p.sku,
    name: p.name,
    price: p.price,
    stock: p.stock,
    category: p.category ? { id: p.category._id.toString(), name: p.category.name } : null,
  }));

  return {
    data,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}
