import mongoose, { ClientSession, Types } from 'mongoose';
import { AppError } from '../../shared/errors/AppError';
import { Product } from '../products/product.model';
import { Order } from './order.model';

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface PlaceOrderInput {
  tenantId: string;
  cashierId: string;
  items: CartLine[];
}

const MAX_TXN_RETRIES = 3;

function isTransientTxnError(err: unknown): boolean {
  const e = err as { hasErrorLabel?: (l: string) => boolean } | null;
  return Boolean(e && typeof e.hasErrorLabel === 'function' && e.hasErrorLabel('TransientTransactionError'));
}

/**
 * Places an order atomically.
 *
 * Guarantees (see DECISIONS.md):
 *  1. Prices are RE-READ from the DB inside the transaction — client prices are ignored.
 *  2. Stock is decremented with a CONDITIONAL update `{ stock: { $gte: qty } }`, so a
 *     decrement that would push stock below zero matches zero docs and we abort.
 *  3. Everything runs in ONE transaction: if any line fails, the whole order is rolled
 *     back and the DB is left unchanged.
 *  4. Concurrency: two cashiers buying the last unit collide on the same document; one
 *     transaction wins, the other either fails the `$gte` guard or hits a WriteConflict
 *     (TransientTransactionError) and is retried/aborted. No oversell is possible.
 */
export async function placeOrder(input: PlaceOrderInput) {
  const { tenantId, cashierId, items } = input;

  if (!items || items.length === 0) {
    throw AppError.badRequest('Cart is empty');
  }

  // Collapse duplicate productIds so a product is only decremented once.
  const quantityByProduct = new Map<string, number>();
  for (const line of items) {
    if (!Types.ObjectId.isValid(line.productId)) {
      throw AppError.badRequest(`Invalid productId: ${line.productId}`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1) {
      throw AppError.badRequest(`Invalid quantity for product ${line.productId}`);
    }
    quantityByProduct.set(
      line.productId,
      (quantityByProduct.get(line.productId) ?? 0) + line.quantity,
    );
  }

  const tenantObjectId = new Types.ObjectId(tenantId);

  let attempt = 0;
  // Retry loop strictly for transient transaction (write-conflict) errors.
  // Business rejections (insufficient stock) are thrown and NOT retried.
  while (true) {
    attempt += 1;
    const session = await mongoose.startSession();
    try {
      let createdOrder;
      await session.withTransaction(async () => {
        createdOrder = await placeOrderInSession(
          session,
          tenantObjectId,
          new Types.ObjectId(cashierId),
          quantityByProduct,
        );
      });
      return createdOrder!;
    } catch (err) {
      if (isTransientTxnError(err) && attempt < MAX_TXN_RETRIES) {
        continue;
      }
      throw err;
    } finally {
      await session.endSession();
    }
  }
}

async function placeOrderInSession(
  session: ClientSession,
  tenantId: Types.ObjectId,
  cashierId: Types.ObjectId,
  quantityByProduct: Map<string, number>,
) {
  const productIds = [...quantityByProduct.keys()].map((id) => new Types.ObjectId(id));

  // Re-read the authoritative product data (incl. costPrice) inside the transaction.
  const products = await Product.find({ _id: { $in: productIds }, tenantId })
    .select('+costPrice')
    .session(session);

  if (products.length !== quantityByProduct.size) {
    throw AppError.unprocessable('One or more products do not exist in this tenant');
  }

  const orderItems = [];
  let total = 0;

  for (const product of products) {
    const qty = quantityByProduct.get(product._id.toString())!;

    // CONDITIONAL, ATOMIC decrement — the no-oversell guard.
    const updateResult = await Product.updateOne(
      { _id: product._id, tenantId, stock: { $gte: qty } },
      { $inc: { stock: -qty, stockVersion: 1 } },
      { session },
    );

    if (updateResult.modifiedCount !== 1) {
      // Not enough stock for this line → abort the entire transaction.
      throw AppError.conflict('Insufficient stock', {
        productId: product._id.toString(),
        name: product.name,
        requested: qty,
        available: product.stock,
      });
    }

    const unitPrice = product.price as number;
    const unitCost = product.costPrice as number;
    const lineTotal = unitPrice * qty;
    total += lineTotal;

    orderItems.push({
      productId: product._id,
      sku: product.sku,
      name: product.name,
      quantity: qty,
      unitPrice,
      lineTotal,
      unitCost,
    });
  }

  const [order] = await Order.create(
    [
      {
        tenantId,
        cashierId,
        status: 'pending_payment' as const,
        items: orderItems,
        total,
      },
    ],
    { session },
  );

  return order;
}

/** Receipt / order detail — cashier-safe (costs stripped at the data layer). */
export async function getOrderForTenant(tenantId: string, orderId: string) {
  if (!Types.ObjectId.isValid(orderId)) {
    throw AppError.badRequest('Invalid order id');
  }
  // No `.select('+unitCost')` here, so unitCost never leaves the data layer.
  const order = await Order.findOne({
    _id: orderId,
    tenantId: new Types.ObjectId(tenantId),
  });

  if (!order) {
    throw AppError.notFound('Order not found');
  }
  return order;
}
