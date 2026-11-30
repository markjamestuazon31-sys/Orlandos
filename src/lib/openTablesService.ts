import { ref, set, remove, onValue } from 'firebase/database';
import { db } from './firebase';
import type { DiscountMode } from './posService';
import type { OrderType } from '../types';

// "Open tables": orders that are SAVED but not paid yet (customer may order more).
// Stored in Firebase at  openTables/<tableKey>  so every device (cashier phone,
// waiter tablet) sees the same open tables in real time.
// Stock is NOT deducted here - it is only deducted when the table is finally charged.

export interface SavedLine {
  key: string;
  productId: string;
  qty: number;
  unitPrice: number;
  name?: string; // only when the line name differs from the menu name, e.g. "Grilled Tuna Belly (350g)"
}

export interface OpenTable {
  id: string; // derived from the table label, e.g. "5" or "vip-1"
  table: string; // label shown to staff
  orderType: OrderType;
  cashier: string;
  lines: SavedLine[];
  discountMode: DiscountMode;
  customDiscount: number;
  guestCount?: number; // Senior/PWD: total customers
  seniorCount?: number; // Senior/PWD: how many seniors
  createdAt: number;
  updatedAt: number;
}

/** Firebase keys can't contain . $ # [ ] / so make the label safe. */
export function tableKey(label: string): string {
  return label.trim().toLowerCase().replace(/[.$#[\]/\s]+/g, '-').replace(/^-+|-+$/g, '');
}

export function openTableTotal(t: OpenTable): number {
  return t.lines.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
}

/** Add new lines onto an existing tab (same product + price = bump quantity). */
export function mergeLines(existing: SavedLine[], added: SavedLine[]): SavedLine[] {
  const out = existing.map((l) => ({ ...l }));
  for (const a of added) {
    const hit = out.find((l) => l.productId === a.productId && l.unitPrice === a.unitPrice);
    if (hit) hit.qty += a.qty;
    else out.push({ ...a });
  }
  return out;
}

export function subscribeToOpenTables(cb: (tables: OpenTable[]) => void): () => void {
  const r = ref(db, 'openTables');
  const unsub = onValue(
    r,
    (snap) => {
      const val = (snap.val() ?? {}) as Record<string, OpenTable>;
      const list = Object.values(val).map((t) => ({ ...t, lines: t.lines ?? [] }));
      list.sort((a, b) => a.createdAt - b.createdAt);
      cb(list);
    },
    () => cb([])
  );
  return () => unsub();
}

export async function saveOpenTable(t: OpenTable): Promise<void> {
  await set(ref(db, `openTables/${t.id}`), t);
}

export async function deleteOpenTable(id: string): Promise<void> {
  await remove(ref(db, `openTables/${id}`));
}
