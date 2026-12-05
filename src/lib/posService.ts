import { eachDayOfInterval, format, parseISO } from 'date-fns';
import { ref, push, update, runTransaction, increment, get } from 'firebase/database';
import { db } from './firebase';
import type { Order, OrderLine, OrderType, PaymentMethod, SaleEntry } from '../types';
import type { PosProduct } from './posMenu';
import { ensureBeginning, needsOpeningCheck, OpeningNotVerifiedError } from './inventoryService';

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
  guests?: number; // total customers on the bill (for the Senior/PWD share)
  seniors?: number; // how many of them are Senior / PWD
  payment: PaymentMethod;
  tendered?: number;
  ownerCharge?: boolean; // charge to owner: deduct stock, record NO sale / money
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Whole numbers only: at least 1 customer, and never more seniors than customers. */
export function seniorCounts(guests?: number, seniors?: number): { guests: number; seniors: number } {
  const g = Math.max(1, Math.floor(guests || 1));
  const s = Math.min(g, Math.max(1, Math.floor(seniors || 1)));
  return { guests: g, seniors: s };
}

/**
 * Senior/PWD: the bill is shared equally by all customers, then 20% comes off ONLY the seniors' share.
 *   e.g. P850 bill, 6 customers, 2 seniors -> seniors' share P283.33 -> discount P56.67 -> pay P793.33
 * (1 customer, 1 senior = 20% of the whole bill).
 * Custom = a peso amount (never more than the subtotal).
 */
export function computeDiscount(
  subtotal: number,
  mode: DiscountMode,
  custom: number,
  guests?: number,
  seniors?: number
): number {
  if (mode === 'senior') {
    const c = seniorCounts(guests, seniors);
    return round2(((subtotal * c.seniors) / c.guests) * 0.2);
  }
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

  // New shift: the carried-over opening stock has to be checked against the shelf first.
  if (await needsOpeningCheck(date)) throw new OpeningNotVerifiedError();

  const counter = await runTransaction(
    ref(db, `daily/${date}/orderCount`),
    (current: number | null) => (current ?? 0) + 1
  );
  const number = counter.snapshot.val() as number;

  const orderKey = push(ref(db, `daily/${date}/orders`)).key as string;
  const now = Date.now();

  const lineTotals = lines.map((l) => round2(l.quantity * l.unitPrice));
  const subtotal = round2(lineTotals.reduce((a, b) => a + b, 0));
  const isOwner = !!input.ownerCharge;
  const discount = isOwner
    ? 0
    : computeDiscount(subtotal, input.discountMode, input.customDiscount, input.guests, input.seniors);
  const total = isOwner ? 0 : round2(subtotal - discount);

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
    // Owner orders never become a sale, so the money reports stay clean.
    if (!isOwner) updates[`daily/${date}/sales/${saleKey}`] = sale;
    return {
      productId: l.product.id,
      name: l.product.name,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      total: lineTotals[i],
      inventoryId: l.product.inventoryId,
      deductions: l.product.deductions,
      saleId: isOwner ? undefined : saleKey,
    };
  });

  addInventoryDeltas(updates, date, orderLines, 1);

  const change =
    !isOwner && input.payment === 'Cash' && input.tendered !== undefined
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
    discountNote:
      !isOwner && input.discountMode === 'senior' && discount > 0
        ? `Senior/PWD: ${seniorCounts(input.guests, input.seniors).seniors} of ${seniorCounts(input.guests, input.seniors).guests} customers`
        : undefined,
    total,
    payment: input.payment,
    tendered: !isOwner && input.payment === 'Cash' ? input.tendered : undefined,
    change,
    ownerCharge: isOwner || undefined,
    ownerValue: isOwner ? subtotal : undefined,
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

/**
 * Every order from `from` to `to` (YYYY-MM-DD, inclusive), newest first.
 * Reads one day at a time (max 93 days) so it stays light.
 */
export async function getOrdersInRange(from: string, to: string): Promise<Order[]> {
  const start = parseISO(from);
  const end = parseISO(to);
  if (end < start) return [];
  let days = eachDayOfInterval({ start, end });
  if (days.length > 93) days = days.slice(days.length - 93);
  const perDay = await Promise.all(
    days.map(async (d) => {
      const date = format(d, 'yyyy-MM-dd');
      const snap = await get(ref(db, `daily/${date}/orders`));
      if (!snap.exists()) return [] as Order[];
      return Object.values(snap.val() as Record<string, Order>)
        .filter(Boolean)
        .map((o) => ({ ...o, date: o.date ?? date, lines: o.lines ? Object.values(o.lines) : [] }));
    })
  );
  return perDay.flat().sort((a, b) => b.timestamp - a.timestamp);
}
