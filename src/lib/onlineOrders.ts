import { initializeApp } from 'firebase/app';
import { initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence, signInAnonymously } from 'firebase/auth';
import { getDatabase, ref, push, set, onValue, runTransaction, type Database } from 'firebase/database';
import { format } from 'date-fns';
import app, { db } from './firebase';
import { saveOpenTable, tableKey } from './openTablesService';

export interface OnlineItem { productId: string; name: string; qty: number; price: number }
export interface Booking { name: string; phone: string; guests: number; date: string; time: string; note: string }
export interface OnlineOrder extends Booking {
  id: string; uid: string; items?: OnlineItem[]; total: number;
  status: 'pending' | 'approved' | 'declined'; createdAt: number;
}
export interface Msg { from: 'customer' | 'cashier'; text: string; at: number }

// Separate app instance, so opening the menu link never logs a cashier out.
const customerApp = initializeApp(app.options, 'customer');
export const customerDb = getDatabase(customerApp);
// Fallbacks for in-app browsers (Facebook, Messenger) that limit storage.
const customerAuth = initializeAuth(customerApp, {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence],
});

/** Silent anonymous ID: the customer sees no login screen. */
export async function customerId(): Promise<string> {
  await customerAuth.authStateReady();
  return (customerAuth.currentUser ?? (await signInAnonymously(customerAuth)).user).uid;
}

export function watch<T>(database: Database, path: string, cb: (v: T | null) => void, fail?: () => void) {
  return onValue(ref(database, path), (s) => cb(s.val() as T | null), fail);
}

export const sendMsg = (database: Database, uid: string, from: Msg['from'], text: string) =>
  set(push(ref(database, `onlineChats/${uid}`)), { from, text: text.trim().slice(0, 500), at: Date.now() });

export async function placeOrder(uid: string, b: Booking, items: OnlineItem[]) {
  const r = push(ref(customerDb, `onlineOrders/${uid}`));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  await set(r, { ...b, id: r.key, uid, items, total, status: 'pending', createdAt: Date.now() });
}

/** Cashier approves or declines. Approved food goes to the POS "Open Tables" for billing. */
export async function decide(o: OnlineOrder, status: 'approved' | 'declined', cashier: string) {
  const res = await runTransaction(ref(db, `onlineOrders/${o.uid}/${o.id}/status`), (cur) =>
    cur === null || cur === 'pending' ? status : undefined
  );
  if (!res.committed) return; // another cashier already handled it
  if (status === 'approved' && o.items?.length) {
    const table = `Online ${o.name} ${o.date} ${o.time} ${o.id.slice(-4)}`;
    await saveOpenTable({
      id: tableKey(table), table, orderType: 'Dine-in', cashier,
      lines: o.items.map((i) => ({ key: i.productId, productId: i.productId, qty: i.qty, unitPrice: i.price })),
      discountMode: 'none', customDiscount: 0, createdAt: Date.now(), updatedAt: Date.now(),
    });
  }
  await sendMsg(db, o.uid, 'cashier', status === 'approved'
    ? `Approved! See you on ${format(new Date(`${o.date}T${o.time}`), "MMM d 'at' h:mm a")}.`
    : 'Sorry, we cannot accept this request. Please message us for another time.');
}
