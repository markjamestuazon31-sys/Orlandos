import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Receipt,
  Search,
  Plus,
  Minus,
  Trash2,
  Printer,
  Banknote,
  CreditCard,
  Smartphone,
  X,
  Save,
  Utensils,
  AlertTriangle,
  UserCheck,
} from 'lucide-react';
import { format } from 'date-fns';
import {
  ensureDailyRecord,
  getTodayDate,
  remainingFromInventory,
  subscribeToDaily,
} from '../lib/dailyService';
import { LOW_STOCK_LIMIT, OpeningNotVerifiedError } from '../lib/inventoryService';
import { CATEGORIES } from '../lib/menu';
import { POS_PRODUCTS, findPosProduct, stockRowFor } from '../lib/posMenu';
import type { PosProduct } from '../lib/posMenu';
import { checkout, computeDiscount, seniorCounts, voidOrder } from '../lib/posService';
import type { DiscountMode } from '../lib/posService';
import type { Order, OrderType, PaymentMethod } from '../types';
import { useAuth } from '../lib/authContext';
import {
  deleteOpenTable,
  mergeLines,
  openTableTotal,
  saveOpenTable,
  subscribeToOpenTables,
  tableKey,
} from '../lib/openTablesService';
import type { OpenTable, SavedLine } from '../lib/openTablesService';

interface CartLine {
  key: string;
  product: PosProduct;
  qty: number;
  unitPrice: number;
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const CASHIER_KEY = 'orlandos-pos-cashier';

const PAYMENT_OPTIONS: { value: PaymentMethod; icon: typeof Banknote }[] = [
  { value: 'Cash', icon: Banknote },
  { value: 'GCash', icon: Smartphone },
  { value: 'Card', icon: CreditCard },
];

// ---- look & feel: category colors + small food icons (no extra packages needed) ----
const CAT_STYLE: Record<string, { c: string; bg: string; glyph: 'bowl' | 'leg' | 'grill' | 'fish' | 'cup' | 'all' }> = {
  All: { c: '#ea580c', bg: '#ffe4cc', glyph: 'all' },
  Breakfast: { c: '#c98200', bg: '#fff0c4', glyph: 'bowl' },
  'Combo Meals': { c: '#1e9e52', bg: '#d9f5e2', glyph: 'leg' },
  Pork: { c: '#dc4a38', bg: '#ffe1db', glyph: 'grill' },
  Beef: { c: '#a5562f', bg: '#f6e3d6', glyph: 'bowl' },
  Seafood: { c: '#0e9f9a', bg: '#d5f3f1', glyph: 'fish' },
  Chicken: { c: '#c98200', bg: '#fff0c4', glyph: 'leg' },
  Pancit: { c: '#b02fc2', bg: '#f7ddfb', glyph: 'bowl' },
  Vegetables: { c: '#2f9e44', bg: '#dff5e3', glyph: 'bowl' },
  Snacks: { c: '#e8590c', bg: '#ffe8d6', glyph: 'grill' },
  Rice: { c: '#9a7b4f', bg: '#f3e8d4', glyph: 'bowl' },
  Drinks: { c: '#7a4fe0', bg: '#ebe1ff', glyph: 'cup' },
  Alcoholic: { c: '#b4232a', bg: '#fde0e1', glyph: 'cup' },
};
const catStyle = (c: string) => CAT_STYLE[c] ?? { c: '#ea580c', bg: '#ffe4cc', glyph: 'bowl' as const };

function Glyph({ name }: { name: string }) {
  const common = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (name === 'fish') return <svg {...common}><path d="M3 12c3-5 8-6 13-3l5-3v12l-5-3c-5 3-10 2-13-3z" /><circle cx="8" cy="11" r="1" /></svg>;
  if (name === 'leg') return <svg {...common}><path d="M15 3a5 5 0 0 1 3 8l-3 3-5-5 3-3a5 5 0 0 1 2-3z" /><path d="M10 13l-5 5 2 2 5-5" /></svg>;
  if (name === 'grill') return <svg {...common}><ellipse cx="12" cy="9" rx="8" ry="3" /><path d="M6 12l-2 8M18 12l2 8M12 12v8M9 6l1-3M14 6l1-3" /></svg>;
  if (name === 'cup') return <svg {...common}><path d="M6 4h12l-1.5 16h-9z" /><path d="M7 9h10" /></svg>;
  if (name === 'all') return <svg {...common}><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></svg>;
  return <svg {...common}><path d="M3 11h18a9 9 0 0 1-18 0z" /><path d="M8 7c0-2 2-2 2-4M14 7c0-2 2-2 2-4" /></svg>;
}

export default function POS() {
  const date = getTodayDate();
  const { user } = useAuth();

  const [view, setView] = useState<'register' | 'tables' | 'orders'>('register');
  const [category, setCategory] = useState('All');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);

  const [cashier, setCashier] = useState(() => {
    try {
      const saved = localStorage.getItem(CASHIER_KEY);
      if (saved) return saved;
    } catch {
      // ignore (private mode etc.)
    }
    return user?.email?.split('@')[0] ?? '';
  });
  const [orderType, setOrderType] = useState<OrderType>('Dine-in');
  const [table, setTable] = useState('');
  const [discountMode, setDiscountMode] = useState<DiscountMode>('none');
  const [customDiscount, setCustomDiscount] = useState('');
  const [guests, setGuests] = useState('1'); // Senior/PWD: total customers sharing the bill
  const [seniors, setSeniors] = useState('1'); // Senior/PWD: how many are seniors
  const [payment, setPayment] = useState<PaymentMethod>('Cash');
  const [tendered, setTendered] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [sizePick, setSizePick] = useState<PosProduct | null>(null); // product waiting for a size
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [openTables, setOpenTables] = useState<OpenTable[]>([]);
  const [activeTableId, setActiveTableId] = useState<string | null>(null); // open table loaded into the cart
  const [lowStock, setLowStock] = useState<{ id: string; name: string; qty: number }[]>([]);
  const [lowPopup, setLowPopup] = useState<{ name: string; qty: number }[]>([]); // items that just dropped below the limit
  const knownLow = useRef<Set<string> | null>(null); // null = first load, don't pop up for what was already low

  // Live list of OPEN TABLES (saved, not paid yet) - same on every device
  useEffect(() => subscribeToOpenTables(setOpenTables), []);

  // Live list of today's orders
  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (rec) => {
        const list = rec?.orders ? Object.values(rec.orders) : [];
        setOrders(list.sort((a, b) => b.number - a.number));

        // Low Stock Alert: every sheet row whose Ending is below the limit
        const low = remainingFromInventory(rec)
          .filter((r) => r.qty < LOW_STOCK_LIMIT)
          .sort((a, b) => a.qty - b.qty);
        setLowStock(low);
        const ids = new Set(low.map((r) => r.id));
        if (knownLow.current) {
          const fresh = low.filter((r) => !knownLow.current!.has(r.id));
          if (fresh.length > 0) setLowPopup(fresh.map((r) => ({ name: r.name, qty: r.qty })));
        }
        knownLow.current = ids;
      });
    })();
    return () => unsub();
  }, [date]);

  const updateCashier = (name: string) => {
    setCashier(name);
    try {
      localStorage.setItem(CASHIER_KEY, name);
    } catch {
      // ignore (private mode etc.)
    }
  };

  // ---------- menu ----------
  const products = useMemo(() => {
    const q = search.trim().toLowerCase();
    return POS_PRODUCTS.filter((p) => {
      const okCat = category === 'All' || p.category === category;
      const okSearch = !q || p.name.toLowerCase().includes(q);
      return okCat && okSearch;
    });
  }, [category, search]);

  const qtyInCart = useMemo(() => {
    const m: Record<string, number> = {};
    cart.forEach((l) => {
      m[l.product.id] = (m[l.product.id] ?? 0) + l.qty;
    });
    return m;
  }, [cart]);

  // ---------- cart ----------
  const addProduct = (p: PosProduct) => {
    if (p.sizes) {
      setSizePick(p); // ask which size first
      return;
    }
    if (p.variablePrice && p.gramRate) {
      // Sold by weight: ask for grams, price = grams x rate (e.g. P1 per gram)
      const raw = window.prompt(`How many grams of ${p.name}?`);
      const grams = Number(raw);
      if (!raw || !Number.isFinite(grams) || grams <= 0) return;
      const amount = Math.round(grams * p.gramRate * 100) / 100;
      setCart((prev) => [
        ...prev,
        {
          key: `${p.id}-${Date.now()}`,
          product: { ...p, name: `${p.name} (${grams}g)` },
          qty: 1,
          unitPrice: amount,
        },
      ]);
      return;
    }
    if (p.variablePrice) {
      const raw = window.prompt(`Enter the amount for ${p.name} (₱)`);
      const amount = Number(raw);
      if (!raw || !Number.isFinite(amount) || amount <= 0) return;
      setCart((prev) => [
        ...prev,
        { key: `${p.id}-${Date.now()}`, product: p, qty: 1, unitPrice: amount },
      ]);
      return;
    }
    setCart((prev) => {
      const i = prev.findIndex((l) => l.product.id === p.id);
      if (i >= 0) return prev.map((l, idx) => (idx === i ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { key: p.id, product: p, qty: 1, unitPrice: p.price }];
    });
  };

  const changeQty = (key: string, delta: number) =>
    setCart((prev) =>
      prev.map((l) => (l.key === key ? { ...l, qty: l.qty + delta } : l)).filter((l) => l.qty > 0)
    );

  const removeLine = (key: string) => setCart((prev) => prev.filter((l) => l.key !== key));

  const resetOrder = () => {
    setCart([]);
    setTable('');
    setDiscountMode('none');
    setCustomDiscount('');
    setGuests('1');
    setSeniors('1');
    setTendered('');
    setPayment('Cash');
    setOrderType('Dine-in');
    setActiveTableId(null);
    setError('');
  };

  // ---------- totals ----------
  const subtotal = cart.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  const sc = seniorCounts(Number(guests), Number(seniors));
  const seniorShare = Math.round(((subtotal * sc.seniors) / sc.guests) * 100) / 100;
  const discount = computeDiscount(subtotal, discountMode, Number(customDiscount) || 0, sc.guests, sc.seniors);
  const total = Math.round((subtotal - discount) * 100) / 100;
  const tenderedNum = Number(tendered) || 0;
  const change = Math.round((tenderedNum - total) * 100) / 100;

  const handlePay = async () => {
    setError('');
    if (cart.length === 0) return;
    if (!cashier.trim()) {
      setError('Enter the cashier name first.');
      return;
    }
    if (payment === 'Cash' && tenderedNum < total) {
      setError('Cash received is less than the total.');
      return;
    }
    setBusy(true);
    try {
      const order = await checkout({
        date,
        cashier: cashier.trim(),
        orderType,
        table: orderType === 'Dine-in' ? table.trim() : '',
        lines: cart.map((l) => ({ product: l.product, quantity: l.qty, unitPrice: l.unitPrice })),
        discountMode,
        customDiscount: Number(customDiscount) || 0,
        guests: sc.guests,
        seniors: sc.seniors,
        payment,
        tendered: payment === 'Cash' ? tenderedNum : undefined,
      });
      setReceipt(order);
      if (activeTableId) await deleteOpenTable(activeTableId).catch(() => undefined);
      resetOrder();
    } catch (err) {
      setError(
        err instanceof OpeningNotVerifiedError
          ? err.message
          : 'Could not save the order. Check your connection and try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  // Owner takes the food: stock goes down, but it is NOT counted as sales / money.
  const handleChargeToOwner = async () => {
    setError('');
    if (cart.length === 0) return;
    if (!cashier.trim()) {
      setError('Enter the cashier name first.');
      return;
    }
    if (!confirm(`Charge this order to the OWNER?\nStock will be deducted but it will NOT count as sales (no money).`)) return;
    setBusy(true);
    try {
      const order = await checkout({
        date,
        cashier: cashier.trim(),
        orderType,
        table: orderType === 'Dine-in' ? table.trim() : '',
        lines: cart.map((l) => ({ product: l.product, quantity: l.qty, unitPrice: l.unitPrice })),
        discountMode: 'none',
        customDiscount: 0,
        payment: 'Cash',
        ownerCharge: true,
      });
      setReceipt(order);
      if (activeTableId) await deleteOpenTable(activeTableId).catch(() => undefined);
      resetOrder();
    } catch (err) {
      setError(
        err instanceof OpeningNotVerifiedError
          ? err.message
          : 'Could not save the order. Check your connection and try again.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleVoid = async (order: Order) => {
    if (!confirm(`Void order #${order.number} (${peso(order.total)})? Stock will be returned.`)) return;
    try {
      await voidOrder(date, order);
    } catch {
      setError('Could not void the order. Try again.');
    }
  };

  // ---------- open tables: SAVE the order without paying (stock is taken when it is charged) ----------
  const flash = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice(''), 3000);
  };

  const handleSaveTable = async () => {
    setError('');
    if (cart.length === 0) return;
    const label = table.trim();
    if (!label) {
      setError('Enter the table no. first, then press Save Table.');
      return;
    }
    if (!cashier.trim()) {
      setError('Enter the cashier name first.');
      return;
    }
    const id = tableKey(label);
    if (!id) {
      setError('Table no. has no usable characters.');
      return;
    }
    const lines: SavedLine[] = cart.map((l) => {
      const base = findPosProduct(l.product.id);
      const line: SavedLine = {
        key: l.key,
        productId: l.product.id,
        qty: l.qty,
        unitPrice: l.unitPrice,
      };
      if (base && base.name !== l.product.name) line.name = l.product.name;
      return line;
    });
    const existing = openTables.find((t) => t.id === id);
    const now = Date.now();
    // Editing a loaded table replaces it; typing a table that is already open adds to it.
    const finalLines = existing && activeTableId !== id ? mergeLines(existing.lines, lines) : lines;
    const record: OpenTable = {
      id,
      table: label,
      orderType,
      cashier: cashier.trim(),
      lines: finalLines,
      discountMode,
      customDiscount: Number(customDiscount) || 0,
      guestCount: sc.guests,
      seniorCount: sc.seniors,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };
    setBusy(true);
    try {
      await saveOpenTable(record);
      // table was renamed while editing -> remove the old one
      if (activeTableId && activeTableId !== id) await deleteOpenTable(activeTableId);
      resetOrder();
      flash(`Table ${label} saved. Find it in Open Tables.`);
    } catch {
      setError('Could not save the table. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadTable = (t: OpenTable) => {
    if (cart.length > 0 && !confirm('Replace the current order with this table?')) return;
    const loaded: CartLine[] = [];
    t.lines.forEach((l) => {
      const base = findPosProduct(l.productId);
      if (!base) return;
      loaded.push({
        key: l.key,
        product: l.name ? { ...base, name: l.name } : base,
        qty: l.qty,
        unitPrice: l.unitPrice,
      });
    });
    setCart(loaded);
    setTable(t.table);
    setOrderType(t.orderType);
    setDiscountMode(t.discountMode ?? 'none');
    setCustomDiscount(t.customDiscount ? String(t.customDiscount) : '');
    setGuests(String(t.guestCount ?? 1));
    setSeniors(String(t.seniorCount ?? 1));
    setTendered('');
    setPayment('Cash');
    setActiveTableId(t.id);
    setError('');
    setView('register');
  };

  const handleDeleteTable = async (t: OpenTable) => {
    if (!confirm(`Delete open table ${t.table}? The saved order will be lost.`)) return;
    try {
      await deleteOpenTable(t.id);
      if (activeTableId === t.id) resetOrder();
    } catch {
      setError('Could not delete the table. Try again.');
    }
  };

  // ---------- end-of-shift numbers ----------
  const daySummary = useMemo(() => {
    const valid = orders.filter((o) => !o.voided && !o.ownerCharge); // owner orders are not sales
    const byMethod = { Cash: 0, GCash: 0, Card: 0 } as Record<PaymentMethod, number>;
    valid.forEach((o) => {
      byMethod[o.payment] += o.total;
    });
    return {
      count: valid.length,
      total: valid.reduce((s, o) => s + o.total, 0),
      byMethod,
    };
  }, [orders]);

  const quickCash = [100, 200, 500, 1000];

  // stock row -> how many are left (only rows below the Low Stock limit)
  const lowById = useMemo(() => {
    const m: Record<string, number> = {};
    lowStock.forEach((r) => {
      m[r.id] = r.qty;
    });
    return m;
  }, [lowStock]);

  return (
    <div className="space-y-5">
      {/* print only the receipt */}
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .receipt-print, .receipt-print * { visibility: visible !important; }
        .receipt-print { position: absolute; left: 0; top: 0; width: 100%; }
      }`}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-4xl font-bold text-[#7c2d12] flex items-center gap-2">
          <Receipt className="w-7 h-7 text-orange-400" />
          POS / Cashier
        </h2>
        <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1 rounded-2xl p-1 bg-slate-800 border border-slate-700">
          {(['register', 'tables', 'orders'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`px-4 min-h-[44px] rounded-xl text-sm font-semibold ${
                view === v ? 'bg-[#7c2d12] text-white' : 'text-slate-300 hover:bg-orange-50'
              }`}
            >
              {v === 'register'
                ? 'Register'
                : v === 'tables'
                ? `Open Tables (${openTables.length})`
                : `Today's Orders (${daySummary.count})`}
            </button>
          ))}
        </div>
        </div>
      </div>

      {error && (
        <p className="text-sm text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-2">
          {error}
        </p>
      )}

      {lowPopup.length > 0 && (
        <div className="fixed top-4 right-4 left-4 sm:left-auto sm:w-96 z-[60] rounded-2xl border border-red-300 bg-red-50 p-4 shadow-2xl">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-400 shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-bold text-red-700">Low Stock Alert</p>
              <ul className="mt-1 text-sm text-red-800 space-y-0.5">
                {lowPopup.map((i) => (
                  <li key={i.name}>
                    {i.name}: {i.qty <= 0 ? 'OUT OF STOCK' : `${i.qty} left`}
                  </li>
                ))}
              </ul>
            </div>
            <button
              onClick={() => setLowPopup([])}
              aria-label="Close alert"
              className="text-red-500 hover:text-red-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {lowStock.length > 0 && (
        <details className="rounded-2xl border border-amber-300 bg-amber-100 px-4 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-amber-900 flex items-center gap-2 list-none">
            <AlertTriangle className="w-4 h-4" />
            Low Stock Alert - {lowStock.length} item{lowStock.length > 1 ? 's' : ''} below {LOW_STOCK_LIMIT}
            <span className="ml-auto text-xs font-normal text-amber-700">tap to see</span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-2">
            {lowStock.map((i) => (
              <span key={i.id} className="px-2.5 py-1 bg-white border border-amber-200 text-red-700 font-semibold text-xs rounded-lg">
                {i.name}: {i.qty <= 0 ? 'OUT' : i.qty}
              </span>
            ))}
          </div>
        </details>
      )}

      {notice && (
        <p className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2">
          {notice}
        </p>
      )}

      {/* Size chooser (e.g. Pampano) */}
      {sizePick && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70"
          onClick={() => setSizePick(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-slate-800 border border-slate-600 p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-bold text-[#2b1a0e]">Choose size - {sizePick.name}</h3>
            <div className="space-y-2">
              {sizePick.sizes?.map((s) => (
                <button
                  key={s.product.id}
                  onClick={() => {
                    addProduct(s.product);
                    setSizePick(null);
                  }}
                  className="w-full flex items-center justify-between px-4 py-4 rounded-xl bg-slate-900 border border-slate-700 hover:border-orange-500/60 active:bg-slate-700 text-[#2b1a0e] font-semibold"
                >
                  <span>{s.label}</span>
                  <span className="text-orange-400">{peso(s.product.price)}</span>
                </button>
              ))}
            </div>
            <button
              onClick={() => setSizePick(null)}
              className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-sm font-semibold text-[#2b1a0e]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {view === 'tables' ? (
        /* ---------------- OPEN TABLES ---------------- */
        <div className="space-y-3">
          {openTables.length === 0 && (
            <p className="text-center text-slate-500 py-10">
              No open tables. In Register, type the table no. and press Save Table.
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {openTables.map((t) => {
              const sub = openTableTotal(t);
              const disc = computeDiscount(sub, t.discountMode ?? 'none', t.customDiscount ?? 0, t.guestCount, t.seniorCount);
              return (
                <div
                  key={t.id}
                  className="rounded-2xl border border-slate-700/60 bg-slate-800/50 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-bold text-[#2b1a0e] flex items-center gap-2">
                        <Utensils className="w-5 h-5 text-orange-400" />
                        Table {t.table}
                      </p>
                      <p className="text-xs text-slate-500">
                        {t.orderType} · {t.cashier} · saved {format(t.updatedAt, 'h:mm a')}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-orange-400">{peso(Math.round((sub - disc) * 100) / 100)}</p>
                  </div>
                  <ul className="text-sm text-slate-300 space-y-0.5">
                    {t.lines.map((l) => (
                      <li key={l.key} className="flex justify-between gap-2">
                        <span className="truncate">
                          {l.qty} × {l.name ?? findPosProduct(l.productId)?.name ?? l.productId}
                        </span>
                        <span className="text-slate-500">{peso(l.qty * l.unitPrice)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleLoadTable(t)}
                      className="flex-1 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-bold text-white"
                    >
                      Add items / Charge
                    </button>
                    <button
                      onClick={() => handleDeleteTable(t)}
                      className="px-3 rounded-xl bg-slate-700 hover:bg-red-500/30 hover:text-red-300 text-slate-300"
                      aria-label="Delete table"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : view === 'register' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_404px] gap-5 items-start">
          {/* ---------------- MENU ---------------- */}
          <div className="space-y-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search menu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 h-12 bg-white border border-slate-700 rounded-full text-[15px] text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
              />
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-5 xl:grid-cols-7 gap-2.5">
              {['All', ...CATEGORIES].map((c) => {
                const st = catStyle(c);
                const count = c === 'All' ? POS_PRODUCTS.length : POS_PRODUCTS.filter((x) => x.category === c).length;
                const on = category === c;
                return (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    style={{
                      background: st.bg,
                      color: st.c,
                      borderColor: on ? st.c : 'transparent',
                      boxShadow: on ? `0 6px 16px ${st.c}40` : undefined,
                    }}
                    className="flex flex-col items-center justify-center gap-0.5 h-[72px] rounded-2xl border-2 text-[13px] font-bold"
                  >
                    <Glyph name={st.glyph} />
                    <span className="leading-none">{c}</span>
                    <span className="text-[11px] font-semibold opacity-70 leading-none">{count}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
              {products.map((p) => {
                const inCart = qtyInCart[p.id] ?? 0;
                const color = catStyle(p.category).c;
                const row = stockRowFor(p.sizes ? p.sizes[0].product.id : p.id);
                const left = row !== undefined ? lowById[row] : undefined;
                return (
                  <button
                    key={p.id}
                    onClick={() => addProduct(p)}
                    className={`relative text-left pl-5 pr-3 py-3 min-h-[118px] rounded-[20px] border flex flex-col overflow-hidden active:scale-[0.98] transition shadow-[0_3px_0_#ebd7bc] ${
                      inCart > 0
                        ? 'bg-orange-50 border-orange-500 ring-2 ring-orange-500/40'
                        : 'bg-white border-slate-700 hover:border-orange-400'
                    }`}
                  >
                    <span className="absolute left-0 top-0 bottom-0 w-[7px]" style={{ background: color }} />
                    {inCart > 0 && (
                      <span className="absolute top-2.5 right-2.5 min-w-[30px] h-[30px] px-2 rounded-full bg-green-600 text-white text-sm font-bold flex items-center justify-center shadow-md shadow-green-600/40">
                        {inCart}
                      </span>
                    )}
                    {left !== undefined && (
                      <span className="self-start mb-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold">
                        {left <= 0 ? 'OUT' : `${left} left`}
                      </span>
                    )}
                    <span className="flex-1 pr-12 text-base font-semibold text-[#2b1a0e] leading-tight">{p.name}</span>
                    <span className="text-xl font-bold text-orange-600 mt-1">
                      {p.sizes
                        ? `${peso(Math.min(...p.sizes.map((x) => x.product.price)))} - ${peso(Math.max(...p.sizes.map((x) => x.product.price)))}`
                        : p.gramRate
                        ? `${peso(p.gramRate)} per gram`
                        : p.variablePrice
                        ? 'Enter amount'
                        : peso(p.price)}
                    </span>
                    <span
                      className={`absolute right-3 bottom-3 w-10 h-10 rounded-full flex items-center justify-center text-2xl font-bold ${
                        inCart > 0 ? 'bg-orange-500 text-white' : 'bg-orange-100 text-orange-600'
                      }`}
                    >
                      +
                    </span>
                  </button>
                );
              })}
            </div>
            {products.length === 0 && (
              <p className="text-center text-slate-500 py-8">No items found</p>
            )}
          </div>

          {/* ---------------- CURRENT ORDER ---------------- */}
          <div className="ticket rounded-t-3xl border border-slate-700 bg-white p-5 space-y-4 shadow-lg shadow-orange-900/10 lg:sticky lg:top-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-3xl uppercase tracking-wide text-[#7c2d12]">Current Order</h3>
              {cart.length > 0 && (
                <button
                  onClick={resetOrder}
                  className="text-xs text-slate-400 hover:text-red-400 flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Clear
                </button>
              )}
            </div>

            {(table.trim() !== '' || openTables.some((t) => t.id !== activeTableId)) && (
              <div className="flex flex-wrap gap-2 pb-3 border-b-2 border-dashed border-[#ebd7bc]">
                {table.trim() !== '' && (
                  <span className="px-3 py-1.5 rounded-xl bg-orange-500 text-white text-xs font-bold">
                    Table {table.trim()} · {orderType}
                  </span>
                )}
                {openTables
                  .filter((t) => t.id !== activeTableId)
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => handleLoadTable(t)}
                      className="px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 text-xs font-bold hover:bg-amber-200"
                    >
                      T{t.table} · {peso(openTableTotal(t))}
                    </button>
                  ))}
              </div>
            )}
            {activeTableId && (
              <p className="text-xs font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
                Editing open table {table || activeTableId}. Press Save Table to keep it, or Charge to pay it.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Cashier name"
                value={cashier}
                onChange={(e) => updateCashier(e.target.value)}
                className="col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
              />
              {(['Dine-in', 'Take-out'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setOrderType(t)}
                  className={`min-h-[44px] rounded-xl text-sm font-semibold border ${
                    orderType === t
                      ? 'bg-orange-500/20 border-orange-500 text-orange-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {t}
                </button>
              ))}
              {orderType === 'Dine-in' && (
                <input
                  type="text"
                  placeholder="Table no. (optional)"
                  value={table}
                  onChange={(e) => setTable(e.target.value)}
                  className="col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                />
              )}
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-dashed divide-[#ebd7bc]">
              {cart.length === 0 && (
                <p className="text-sm text-slate-500 py-6 text-center">Tap items to add them</p>
              )}
              {cart.map((l) => (
                <div key={l.key} className="py-2 flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#2b1a0e] truncate">{l.product.name}</p>
                    <p className="text-xs text-slate-500">{peso(l.unitPrice)} each</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => changeQty(l.key, -1)}
                      className="w-9 h-9 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-700 flex items-center justify-center"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center text-sm font-semibold text-[#2b1a0e]">{l.qty}</span>
                    <button
                      onClick={() => changeQty(l.key, 1)}
                      className="w-9 h-9 rounded-full bg-orange-100 hover:bg-orange-200 text-orange-700 flex items-center justify-center"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="w-20 text-right text-sm font-semibold text-[#2b1a0e]">
                    {peso(l.qty * l.unitPrice)}
                  </p>
                  <button
                    onClick={() => removeLine(l.key)}
                    className="text-slate-500 hover:text-red-400"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {cart.length > 0 && (
              <>
                <div className="space-y-2">
                  <select
                    value={discountMode}
                    onChange={(e) => setDiscountMode(e.target.value as DiscountMode)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                  >
                    <option value="none">No discount</option>
                    <option value="senior">Senior / PWD (20% of seniors' share)</option>
                    <option value="custom">Custom discount (₱)</option>
                  </select>
                  {discountMode === 'senior' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="text-xs text-slate-400">
                          Total customers
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            value={guests}
                            onChange={(e) => setGuests(e.target.value)}
                            className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                          />
                        </label>
                        <label className="text-xs text-slate-400">
                          Senior / PWD
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            value={seniors}
                            onChange={(e) => setSeniors(e.target.value)}
                            className="mt-1 w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                          />
                        </label>
                      </div>
                      <p className="text-xs text-slate-400">
                        Bill {peso(subtotal)} ÷ {sc.guests} × {sc.seniors} = seniors&apos; share {peso(seniorShare)} →
                        20% = <span className="text-emerald-400 font-semibold">{peso(discount)}</span>
                      </p>
                    </div>
                  )}
                  {discountMode === 'custom' && (
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="Discount amount"
                      value={customDiscount}
                      onChange={(e) => setCustomDiscount(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                    />
                  )}
                </div>

                <div className="space-y-1 text-sm">
                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal</span>
                    <span>{peso(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Discount</span>
                      <span>−{peso(discount)}</span>
                    </div>
                  )}
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="font-display text-3xl uppercase tracking-wide text-[#2b1a0e]">Total</span>
                    <span className="text-3xl font-bold text-orange-300">{peso(total)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_OPTIONS.map(({ value, icon: Icon }) => (
                    <button
                      key={value}
                      onClick={() => setPayment(value)}
                      className={`min-h-[56px] rounded-xl text-xs font-semibold border flex flex-col items-center justify-center gap-1 ${
                        payment === value
                          ? 'bg-orange-500/20 border-orange-500 text-orange-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      {value}
                    </button>
                  ))}
                </div>

                {payment === 'Cash' && (
                  <div className="space-y-2">
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="Cash received"
                      value={tendered}
                      onChange={(e) => setTendered(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-base text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setTendered(String(total))}
                        className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-xs font-bold text-amber-900"
                      >
                        Exact
                      </button>
                      {quickCash.map((a) => (
                        <button
                          key={a}
                          onClick={() => setTendered(String(a))}
                          className="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-xs font-bold text-amber-900"
                        >
                          ₱{a}
                        </button>
                      ))}
                    </div>
                    {tendered !== '' && (
                      <div
                        className={`flex justify-between text-sm font-semibold ${
                          change >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        <span>{change >= 0 ? 'Change' : 'Short by'}</span>
                        <span>{peso(Math.abs(change))}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    onClick={handleSaveTable}
                    disabled={busy}
                    className="flex items-center justify-center gap-2 px-5 min-h-[60px] rounded-full border-2 border-orange-500 text-orange-700 hover:bg-orange-50 disabled:opacity-50 text-sm font-bold"
                  >
                    <Save className="w-4 h-4" />
                    Save Table
                  </button>
                  <button
                    onClick={handlePay}
                    disabled={busy}
                    className="flex-1 min-h-[60px] rounded-full bg-gradient-to-br from-green-500 to-green-600 hover:from-green-400 text-white disabled:opacity-50 text-xl font-bold shadow-[0_6px_0_#0f7a36] active:translate-y-[3px] active:shadow-[0_3px_0_#0f7a36]"
                  >
                    {busy ? 'Saving...' : `Charge ${peso(total)}`}
                  </button>
                </div>
                <button
                  onClick={handleChargeToOwner}
                  disabled={busy}
                  className="mx-auto flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-700 text-slate-500 hover:text-orange-700 hover:border-orange-400 hover:bg-orange-50 disabled:opacity-50 text-xs font-semibold"
                  title="Deduct stock only. Not counted as sales."
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Charge to Owner
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        /* ---------------- TODAY'S ORDERS ---------------- */
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Orders</p>
              <p className="text-xl font-bold text-[#2b1a0e]">{daySummary.count}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Total sales</p>
              <p className="text-xl font-bold text-orange-400">{peso(daySummary.total)}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Cash in drawer (sales)</p>
              <p className="text-xl font-bold text-[#2b1a0e]">{peso(daySummary.byMethod.Cash)}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">GCash / Card</p>
              <p className="text-xl font-bold text-[#2b1a0e]">
                {peso(daySummary.byMethod.GCash + daySummary.byMethod.Card)}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 divide-y divide-slate-700/40">
            {orders.length === 0 && (
              <p className="text-center text-slate-500 py-10">No orders yet today</p>
            )}
            {orders.map((o) => (
              <div key={o.id} className={`p-4 ${o.voided ? 'opacity-50' : ''}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className={`font-semibold text-[#2b1a0e] ${o.voided ? 'line-through' : ''}`}>
                      Order #{o.number} · {o.ownerCharge ? `OWNER (${peso(o.ownerValue ?? o.subtotal)} not counted)` : peso(o.total)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {format(o.timestamp, 'h:mm a')} · {o.cashier} · {o.orderType}
                      {o.table ? ` · Table ${o.table}` : ''} · {o.ownerCharge ? 'Charged to owner' : o.payment}
                      {o.voided ? ' · VOIDED' : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setReceipt(o)}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-[#2b1a0e]"
                    >
                      Receipt
                    </button>
                    {!o.voided && (
                      <button
                        onClick={() => handleVoid(o)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-red-300"
                      >
                        Void
                      </button>
                    )}
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-2">
                  {o.lines.map((l) => `${l.quantity}× ${l.name}`).join(', ')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- RECEIPT ---------------- */}
      {receipt && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="bg-white text-black rounded-xl w-full max-w-sm max-h-[90vh] overflow-auto">
            <div className="receipt-print p-5 font-mono text-xs space-y-2">
              <div className="text-center">
                <p className="text-base font-bold">ORLANDO&apos;S GRILL</p>
                <p>Diversion Road, Brgy. Socorro</p>
                <p>Catbalogan City</p>
              </div>
              <div className="border-t border-dashed border-black pt-2">
                <p>Order #{receipt.number}</p>
                <p>{format(receipt.timestamp, 'MMM d, yyyy h:mm a')}</p>
                <p>
                  Cashier: {receipt.cashier} · {receipt.orderType}
                  {receipt.table ? ` · Table ${receipt.table}` : ''}
                </p>
                {receipt.voided && <p className="font-bold">*** VOIDED ***</p>}
                {receipt.ownerCharge && <p className="font-bold">*** CHARGED TO OWNER ***</p>}
              </div>
              <div className="border-t border-dashed border-black pt-2 space-y-1">
                {receipt.lines.map((l, i) => (
                  <div key={`${l.productId}-${i}`} className="flex justify-between gap-2">
                    <span>
                      {l.quantity} × {l.name}
                    </span>
                    <span>{peso(l.total)}</span>
                  </div>
                ))}
              </div>
              <div className="border-t border-dashed border-black pt-2 space-y-1">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{peso(receipt.subtotal)}</span>
                </div>
                {receipt.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>−{peso(receipt.discount)}</span>
                  </div>
                )}
                {receipt.discountNote && (
                  <div className="text-[10px] text-right">{receipt.discountNote}</div>
                )}
                {receipt.ownerCharge ? (
                  <div className="flex justify-between text-sm font-bold">
                    <span>OWNER (no payment)</span>
                    <span>{peso(0)}</span>
                  </div>
                ) : (
                  <>
                    <div className="flex justify-between text-sm font-bold">
                      <span>TOTAL</span>
                      <span>{peso(receipt.total)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Paid by {receipt.payment}</span>
                      <span>{receipt.tendered !== undefined ? peso(receipt.tendered) : ''}</span>
                    </div>
                  </>
                )}
                {receipt.change !== undefined && (
                  <div className="flex justify-between font-bold">
                    <span>Change</span>
                    <span>{peso(receipt.change)}</span>
                  </div>
                )}
              </div>
              {!receipt.ownerCharge && <p className="text-center pt-2">Thank you! Please come again.</p>}
            </div>
            <div className="flex gap-2 p-4 border-t border-slate-200">
              <button
                onClick={() => window.print()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-orange-100 hover:bg-orange-200 text-orange-900 text-sm font-semibold"
              >
                <Printer className="w-4 h-4" /> Print
              </button>
              <button
                onClick={() => setReceipt(null)}
                className="flex-1 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold"
              >
                New order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
