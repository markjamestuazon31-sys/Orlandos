import { ref, push, update, runTransaction, increment } from 'firebase/database';
import { db } from './firebase';
import type { Order, OrderLine, OrderType, PaymentMethod, SaleEntry } from '../types';
import type { PosProduct } from './posMenu';
import { ensureBeginning } from './inventoryService';

export type DiscountMode = 'none' | 'senior' | 'custom';

export interface CheckoutLine {
  product: PosProduct;
  quantity: number;
  unitPrice: number;
}

export interface CheckoutInput {
  date: string;
  cashier: string;
  orderType: OrderType;
  table: string;
  lines: CheckoutLine[];
  discountMode: DiscountMode;
  customDiscount: number;
  payment: PaymentMethod;
  tendered?: number;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Senior/PWD = flat 20% of the subtotal. Custom = a peso amount (never more than the subtotal). */
export function computeDiscount(subtotal: number, mode: DiscountMode, custom: number): number {
  if (mode === 'senior') return round2(subtotal * 0.2);
  if (mode === 'custom') return round2(Math.min(Math.max(custom, 0), subtotal));
  return 0;
}

function addInventoryDeltas(
  updates: Record<string, unknown>,
  date: string,
  lines: { inventoryId?: string; deductions?: { inventoryId: string; qty: number }[]; quantity: number }[],
  sign: 1 | -1
) {
  // One entry per inventory row (multi-path updates can't repeat a path).
  // A product can take stock from several rows (e.g. Bam-i -> Sotanghon + Canton).
  const totals: Record<string, number> = {};
  lines.forEach((l) => {
    const rules = l.deductions ?? (l.inventoryId ? [{ inventoryId: l.inventoryId, qty: 1 }] : []);
    rules.forEach((r) => {
      totals[r.inventoryId] = (totals[r.inventoryId] ?? 0) + r.qty * l.quantity;
    });
  });
  Object.keys(totals).forEach((id) => {
    updates[`daily/${date}/inventory/${id}/sales`] = increment(sign * totals[id]);
  });
}

/**
 * Saves a paid order in ONE atomic write:
 *  - the order itself (for the receipt / today's orders list)
 *  - one sale entry per line (so Dashboard + End of Day report keep working)
 *  - +quantity on the matching Inventory Sheet "Sales" cells
 */
export async function checkout(input: CheckoutInput): Promise<Order> {
  const { date, lines } = input;

  // First sale of a new day: make sure Beginning already holds yesterday's closing stock.
  try {
    await ensureBeginning(date);
  } catch {
    // never block a sale because of the carry-over
  }

  const counter = await runTransaction(
    ref(db, `daily/${date}/orderCount`),
    (current: number | null) => (current ?? 0) + 1
  );
  const number = counter.snapshot.val() as number;

  const orderKey = push(ref(db, `daily/${date}/orders`)).key as string;
  const now = Date.now();

  const lineTotals = lines.map((l) => round2(l.quantity * l.unitPrice));
  const subtotal = round2(lineTotals.reduce((a, b) => a + b, 0));
  const discount = computeDiscount(subtotal, input.discountMode, input.customDiscount);
  const total = round2(subtotal - discount);

  // Spread the discount across the lines so the sales reports add up to what was really paid.
  let remaining = discount;
  const shares = lineTotals.map((t, i) => {
    if (i === lineTotals.length - 1) return round2(remaining);
    const share = subtotal > 0 ? round2((discount * t) / subtotal) : 0;
    remaining = round2(remaining - share);
    return share;
  });

  const updates: Record<string, unknown> = {};
  const orderLines: OrderLine[] = lines.map((l, i) => {
    const saleKey = push(ref(db, `daily/${date}/sales`)).key as string;
    const sale: Omit<SaleEntry, 'id'> & { id: string } = {
      id: saleKey,
      itemId: l.product.id,
      itemName: l.product.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      total: round2(lineTotals[i] - shares[i]),
      timestamp: now,
      recordedBy: input.cashier,
    };
    updates[`daily/${date}/sales/${saleKey}`] = sale;
    return {
      productId: l.product.id,
      name: l.product.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      total: lineTotals[i],
      inventoryId: l.product.inventoryId,
      deductions: l.product.deductions,
      saleId: saleKey,
    };
  });

  addInventoryDeltas(updates, date, orderLines, 1);

  const change =
    input.payment === 'Cash' && input.tendered !== undefined
      ? round2(input.tendered - total)
      : undefined;

  const order: Order = {
    id: orderKey,
    number,
    date,
    timestamp: now,
    cashier: input.cashier,
    orderType: input.orderType,
    table: input.table || undefined,
    lines: orderLines,
    subtotal,
    discount,
    total,
    payment: input.payment,
    tendered: input.payment === 'Cash' ? input.tendered : undefined,
    change,
  };

  // Realtime Database rejects `undefined`, so drop those keys before saving.
  const cleanOrder = JSON.parse(JSON.stringify(order)) as Order;
  updates[`daily/${date}/orders/${orderKey}`] = cleanOrder;

  await update(ref(db), updates);
  return cleanOrder;
}

/** Void an order: marks it voided, removes its sales, and gives the stock back on the Inventory Sheet. */
export async function voidOrder(date: string, order: Order): Promise<void> {
  const updates: Record<string, unknown> = {};
  updates[`daily/${date}/orders/${order.id}/voided`] = true;
  order.lines.forEach((l) => {
    if (l.saleId) updates[`daily/${date}/sales/${l.saleId}`] = null;
  });
  addInventoryDeltas(updates, date, order.lines, -1);
  await update(ref(db), updates);
}
