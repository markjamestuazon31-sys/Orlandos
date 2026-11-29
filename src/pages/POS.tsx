import { useEffect, useMemo, useState } from 'react';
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
  LogOut,
  ShoppingBag,
  Save,
  UtensilsCrossed,
} from 'lucide-react';
import { format } from 'date-fns';
import { ensureDailyRecord, getTodayDate, subscribeToDaily } from '../lib/dailyService';
import { CATEGORIES } from '../lib/menu';
import { POS_PRODUCTS } from '../lib/posMenu';
import type { PosProduct } from '../lib/posMenu';
import { checkout, computeDiscount, voidOrder } from '../lib/posService';
import type { DiscountMode } from '../lib/posService';
import type { Order, OrderType, PaymentMethod } from '../types';
import { useAuth } from '../lib/authContext';
import { endShift } from '../lib/shiftReport';
import type { ShiftSnapshot } from '../lib/shiftReport';
import ShiftEndForm from '../components/ShiftEndForm';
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
  const [payment, setPayment] = useState<PaymentMethod>('Cash');
  const [tendered, setTendered] = useState('');

  const [orders, setOrders] = useState<Order[]>([]);
  const [receipt, setReceipt] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Saved (unpaid) tables, live from Firebase. activeTableId = the saved table currently loaded in the cart.
  const [openTables, setOpenTables] = useState<OpenTable[]>([]);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);

  useEffect(() => subscribeToOpenTables(setOpenTables), []);

  // Live list of today's orders
  useEffect(() => {
    let unsub = () => {};
    (async () => {
      await ensureDailyRecord(date);
      unsub = subscribeToDaily(date, (rec) => {
        const list = rec?.orders ? Object.values(rec.orders) : [];
        setOrders(list.sort((a, b) => b.number - a.number));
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
    setTendered('');
    setPayment('Cash');
    setOrderType('Dine-in');
    setError('');
    setActiveTableId(null);
  };

  // ---------- saved tables ----------
  const rehydrate = (lines: SavedLine[]): CartLine[] =>
    lines.flatMap((l) => {
      const product = POS_PRODUCTS.find((p) => p.id === l.productId);
      return product ? [{ key: l.key, product, qty: l.qty, unitPrice: l.unitPrice }] : [];
    });

  const handleSaveTable = async () => {
    setError('');
    setNotice('');
    if (cart.length === 0) return;
    const label = table.trim();
    const id = tableKey(label);
    if (orderType !== 'Dine-in' || !id) {
      setError('Pick Dine-in and type a table no. to save this order.');
      return;
    }
    setBusy(true);
    try {
      const now = Date.now();
      const existing = openTables.find((t) => t.id === id);
      let lines: SavedLine[] = cart.map((l) => ({
        key: l.key,
        productId: l.product.id,
        qty: l.qty,
        unitPrice: l.unitPrice,
      }));
      // Table already has an open tab and we are NOT editing it -> add these items onto it.
      if (existing && id !== activeTableId) lines = mergeLines(existing.lines, lines);
      await saveOpenTable({
        id,
        table: label,
        orderType: 'Dine-in',
        cashier: cashier.trim(),
        lines,
        discountMode,
        customDiscount: Number(customDiscount) || 0,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      });
      if (activeTableId && activeTableId !== id) await deleteOpenTable(activeTableId);
      resetOrder();
      setNotice(
        existing && id !== activeTableId
          ? `Added to Table ${label}.`
          : `Table ${label} saved. Tap it anytime to add more orders or pay.`
      );
    } catch {
      setError('Could not save the table. Check your connection (and database rules) and try again.');
    } finally {
      setBusy(false);
    }
  };

  const loadTable = (t: OpenTable) => {
    if (
      cart.length > 0 &&
      activeTableId !== t.id &&
      !confirm(`Replace the current order with Table ${t.table}? Items not saved will be cleared.`)
    )
      return;
    setCart(rehydrate(t.lines));
    setTable(t.table);
    setOrderType('Dine-in');
    setDiscountMode(t.discountMode);
    setCustomDiscount(t.customDiscount ? String(t.customDiscount) : '');
    setTendered('');
    setPayment('Cash');
    setError('');
    setNotice('');
    setActiveTableId(t.id);
    setView('register');
  };

  const cancelTable = async (t: OpenTable) => {
    if (!confirm(`Cancel Table ${t.table} (${peso(openTableTotal(t))})? The saved order will be deleted.`)) return;
    try {
      await deleteOpenTable(t.id);
      if (activeTableId === t.id) resetOrder();
    } catch {
      setError('Could not cancel the table. Try again.');
    }
  };

  // ---------- totals ----------
  const subtotal = cart.reduce((sum, l) => sum + l.qty * l.unitPrice, 0);
  const discount = computeDiscount(subtotal, discountMode, Number(customDiscount) || 0);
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
        payment,
        tendered: payment === 'Cash' ? tenderedNum : undefined,
      });
      setReceipt(order);
      // Paid: the saved table (if this order came from one) is now closed.
      if (activeTableId) await deleteOpenTable(activeTableId).catch(() => {});
      resetOrder();
    } catch {
      setError('Could not save the order. Check your connection and try again.');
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

  // ---------- end shift: today's closing stock -> tomorrow's Beginning ----------
  const [ending, setEnding] = useState(false);
  // The paper-style inventory form that opens automatically when the shift ends.
  const [shiftForm, setShiftForm] = useState<{ snapshot: ShiftSnapshot; preparedBy: string } | null>(null);
  const handleEndShift = async () => {
    if (
      !confirm(
        "End shift? The inventory form (Beginning, Deliveries, Sales, Ending...) will be generated, and today's Ending stock (or Actual Count if entered) will become tomorrow's Beginning."
      )
    )
      return;
    setEnding(true);
    setError('');
    try {
      const preparedBy = cashier || user?.email?.split('@')[0] || '';
      const snapshot = await endShift(date, preparedBy);
      setShiftForm({ snapshot, preparedBy });
    } catch {
      setError('Could not end the shift. Check your connection and try again.');
    } finally {
      setEnding(false);
    }
  };

  // ---------- end-of-shift numbers ----------
  const daySummary = useMemo(() => {
    const valid = orders.filter((o) => !o.voided);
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

  return (
    <div className="space-y-5 pb-24 lg:pb-0">
      {/* print only the receipt */}
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .receipt-print, .receipt-print * { visibility: visible !important; }
        .receipt-print { position: absolute; left: 0; top: 0; width: 100%; }
      }`}</style>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <Receipt className="w-6 h-6 text-orange-400" />
          POS / Cashier
        </h2>
        <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={handleEndShift}
          disabled={ending}
          className="flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-slate-700 hover:bg-slate-600 text-white disabled:opacity-50"
        >
          <LogOut className="w-4 h-4" />
          {ending ? 'Ending...' : 'End Shift'}
        </button>
        <div className="flex rounded-xl overflow-hidden border border-slate-700">
          {(
            [
              ['register', 'Register'],
              ['tables', `Open Tables (${openTables.length})`],
              ['orders', `Today's Orders (${daySummary.count})`],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              onClick={() => {
                setView(v);
                setNotice('');
              }}
              className={`px-4 py-2 text-sm font-semibold ${
                view === v ? 'bg-orange-500 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {label}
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
      {notice && (
        <p className="text-sm text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2">
          {notice}
        </p>
      )}

      {/* Phone / tablet: floating bar that jumps to the order panel */}
      {view === 'register' && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 p-3 bg-slate-900/95 border-t border-slate-700/60 backdrop-blur-sm">
          <button
            onClick={() =>
              document.getElementById('pos-cart')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
            className="w-full flex items-center justify-between px-4 py-3.5 rounded-xl bg-orange-500 active:bg-orange-600 text-white font-bold"
          >
            <span>View order ({cart.reduce((n, l) => n + l.qty, 0)} items)</span>
            <span>{peso(total)}</span>
          </button>
        </div>
      )}

      {view === 'register' ? (
        /* minmax(0,1fr) is the key: a plain 1fr can never shrink below its content,
           so the no-wrap category pills used to stretch the grid and push the cart off-screen. */
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_380px] 2xl:grid-cols-[minmax(0,1fr)_420px] gap-5 items-start">
          {/* ---------------- MENU ---------------- */}
          <div className="min-w-0 space-y-4">
            {openTables.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                <span className="shrink-0 flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                  <UtensilsCrossed className="w-4 h-4 text-orange-400" /> Open tables
                </span>
                {openTables.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => loadTable(t)}
                    className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      activeTableId === t.id
                        ? 'bg-orange-500 border-orange-500 text-white'
                        : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-orange-500/60'
                    }`}
                  >
                    Table {t.table} · {peso(openTableTotal(t))}
                  </button>
                ))}
              </div>
            )}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input
                type="text"
                placeholder="Search menu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-800/80 border border-slate-700 rounded-xl text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
              />
            </div>

            <div className="flex gap-2 overflow-x-auto pb-2 -mx-1 px-1">
              {['All', ...CATEGORIES].map((c) => (
                <button
                  key={c}
                  onClick={() => setCategory(c)}
                  className={`shrink-0 whitespace-nowrap px-4 py-2 rounded-full text-xs font-semibold border ${
                    category === c
                      ? 'bg-orange-500 border-orange-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-orange-500/50'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* auto-fill: as many tiles per row as fit, no matter the screen or cart width */}
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {products.map((p) => {
                const inCart = qtyInCart[p.id] ?? 0;
                return (
                  <button
                    key={p.id}
                    onClick={() => addProduct(p)}
                    className={`relative text-left p-3 min-h-[88px] rounded-xl border active:scale-[0.97] transition flex flex-col justify-between ${
                      inCart > 0
                        ? 'bg-orange-500/10 border-orange-500/50'
                        : 'bg-slate-800/70 border-slate-700/70 hover:border-orange-500/60'
                    }`}
                  >
                    {inCart > 0 && (
                      <span className="absolute -top-2 -right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-orange-500 text-white text-xs font-bold flex items-center justify-center shadow-lg shadow-orange-500/30">
                        {inCart}
                      </span>
                    )}
                    <p className="text-sm font-medium text-white leading-snug">{p.name}</p>
                    <p className="text-orange-400 text-sm font-semibold mt-2">
                      {p.variablePrice ? 'Enter amount' : peso(p.price)}
                    </p>
                  </button>
                );
              })}
            </div>
            {products.length === 0 && (
              <p className="text-center text-slate-500 py-8">No items found</p>
            )}
          </div>

          {/* ---------------- CURRENT ORDER ----------------
              Header and checkout footer stay pinned; only the item list scrolls,
              so the Charge button is always on screen. */}
          <div
            id="pos-cart"
            className="min-w-0 flex flex-col rounded-2xl border border-slate-700/60 bg-slate-800/50 overflow-hidden scroll-mt-20
                       lg:sticky lg:top-20 xl:top-6 lg:max-h-[calc(100dvh-6.5rem)] xl:max-h-[calc(100dvh-3rem)]"
          >
            <div className="shrink-0 flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
              <h3 className="font-bold text-white flex items-center gap-2">
                Current Order
                {activeTableId && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-sky-500/20 text-sky-300">
                    Table {table} · open
                  </span>
                )}
                {cart.length > 0 && (
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-300">
                    {cart.reduce((n, l) => n + l.qty, 0)}
                  </span>
                )}
              </h3>
              {cart.length > 0 && (
                <button
                  onClick={resetOrder}
                  className="text-xs text-slate-400 hover:text-red-400 flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Clear
                </button>
              )}
            </div>

            {/* scrollable middle: order details + items */}
            <div className="flex-1 min-h-0 lg:overflow-y-auto p-4 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Cashier name"
                  value={cashier}
                  onChange={(e) => updateCashier(e.target.value)}
                  className="col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                />
                {(['Dine-in', 'Take-out'] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setOrderType(t)}
                    className={`py-2 rounded-lg text-xs font-semibold border ${
                      orderType === t
                        ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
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
                    className="col-span-2 px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                  />
                )}
              </div>

              {cart.length === 0 && (
                <div className="py-8 flex flex-col items-center gap-2 text-slate-500">
                  <ShoppingBag className="w-8 h-8 opacity-60" />
                  <p className="text-sm">Tap items to add them</p>
                </div>
              )}

              {cart.length > 0 && (
                <ul className="divide-y divide-slate-700/50">
                  {cart.map((l) => (
                    <li key={l.key} className="py-2.5 space-y-1.5">
                      {/* row 1: full item name (wraps, never cut off) + remove */}
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm text-white leading-snug break-words">{l.product.name}</p>
                        <button
                          onClick={() => removeLine(l.key)}
                          className="shrink-0 p-1 -m-1 text-slate-500 hover:text-red-400"
                          aria-label={`Remove ${l.product.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      {/* row 2: qty stepper + unit price + line total */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => changeQty(l.key, -1)}
                            aria-label="Decrease quantity"
                            className="w-8 h-8 rounded-md bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center text-sm font-semibold text-white">{l.qty}</span>
                          <button
                            onClick={() => changeQty(l.key, 1)}
                            aria-label="Increase quantity"
                            className="w-8 h-8 rounded-md bg-slate-700 hover:bg-slate-600 text-white flex items-center justify-center"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="ml-2 text-xs text-slate-500">{peso(l.unitPrice)} ea</span>
                        </div>
                        <p className="text-sm font-semibold text-white tabular-nums">
                          {peso(l.qty * l.unitPrice)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* pinned checkout footer */}
            {cart.length > 0 && (
              <div className="shrink-0 p-4 space-y-3 border-t border-slate-700/60 bg-slate-900/60">
                <div className="space-y-2">
                  <select
                    value={discountMode}
                    onChange={(e) => setDiscountMode(e.target.value as DiscountMode)}
                    className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                  >
                    <option value="none">No discount</option>
                    <option value="senior">Senior / PWD (20%)</option>
                    <option value="custom">Custom discount (₱)</option>
                  </select>
                  {discountMode === 'custom' && (
                    <input
                      type="number"
                      inputMode="decimal"
                      placeholder="Discount amount"
                      value={customDiscount}
                      onChange={(e) => setCustomDiscount(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                    />
                  )}
                </div>

                <div className="space-y-1 text-sm">
                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{peso(subtotal)}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>Discount</span>
                      <span className="tabular-nums">−{peso(discount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-2xl font-bold text-white pt-1">
                    <span>TOTAL</span>
                    <span className="tabular-nums">{peso(total)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_OPTIONS.map(({ value, icon: Icon }) => (
                    <button
                      key={value}
                      onClick={() => setPayment(value)}
                      className={`py-2 rounded-lg text-xs font-semibold border flex flex-col items-center gap-1 ${
                        payment === value
                          ? 'bg-orange-500/20 border-orange-500/50 text-orange-300'
                          : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500'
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
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-base text-white focus:outline-none focus:ring-2 focus:ring-orange-500/50"
                    />
                    <div className="grid grid-cols-5 gap-1.5">
                      <button
                        onClick={() => setTendered(String(total))}
                        className="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white"
                      >
                        Exact
                      </button>
                      {quickCash.map((a) => (
                        <button
                          key={a}
                          onClick={() => setTendered(String(a))}
                          className="py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white"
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
                        <span className="tabular-nums">{peso(Math.abs(change))}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-[auto_1fr] gap-2">
                  <button
                    onClick={handleSaveTable}
                    disabled={busy}
                    title="Keep this order open for the table - add more later, pay when they leave"
                    className="px-4 py-3.5 rounded-xl border border-orange-500/50 text-orange-300 hover:bg-orange-500/10 disabled:opacity-50 text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    <Save className="w-4 h-4" />
                    {activeTableId ? 'Update table' : 'Save table'}
                  </button>
                  <button
                    onClick={handlePay}
                    disabled={busy}
                    className="py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-base font-bold shadow-lg shadow-orange-500/20"
                  >
                    {busy ? 'Saving...' : `Charge ${peso(total)}`}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : view === 'tables' ? (
        /* ---------------- OPEN TABLES (saved, not yet paid) ---------------- */
        <div className="space-y-4">
          {openTables.length === 0 ? (
            <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 py-12 px-4 text-center text-slate-500 space-y-2">
              <UtensilsCrossed className="w-8 h-8 mx-auto opacity-60" />
              <p>No open tables.</p>
              <p className="text-xs">
                On the Register, add items, choose Dine-in, type the table no. and press “Save table”.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
              {openTables.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-col rounded-2xl border border-slate-700/60 bg-slate-800/50 overflow-hidden"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
                    <div>
                      <p className="font-bold text-white">Table {t.table}</p>
                      <p className="text-xs text-slate-500">
                        Opened {format(t.createdAt, 'h:mm a')} · {t.cashier || 'no cashier'}
                        {t.updatedAt !== t.createdAt ? ` · updated ${format(t.updatedAt, 'h:mm a')}` : ''}
                      </p>
                    </div>
                    <p className="text-lg font-bold text-orange-400 tabular-nums">{peso(openTableTotal(t))}</p>
                  </div>
                  <ul className="flex-1 px-4 py-3 space-y-1 text-sm text-slate-300 max-h-48 overflow-y-auto">
                    {t.lines.map((l) => {
                      const name = POS_PRODUCTS.find((p) => p.id === l.productId)?.name ?? l.productId;
                      return (
                        <li key={l.key} className="flex justify-between gap-3">
                          <span className="min-w-0 break-words">
                            {l.qty}× {name}
                          </span>
                          <span className="shrink-0 tabular-nums text-slate-400">{peso(l.qty * l.unitPrice)}</span>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="grid grid-cols-[1fr_auto] gap-2 p-3 border-t border-slate-700/50">
                    <button
                      onClick={() => loadTable(t)}
                      className="py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold"
                    >
                      Add more / Pay
                    </button>
                    <button
                      onClick={() => cancelTable(t)}
                      className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 text-sm font-semibold"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ---------------- TODAY'S ORDERS ---------------- */
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Orders</p>
              <p className="text-xl font-bold text-white">{daySummary.count}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Total sales</p>
              <p className="text-xl font-bold text-orange-400">{peso(daySummary.total)}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">Cash in drawer (sales)</p>
              <p className="text-xl font-bold text-white">{peso(daySummary.byMethod.Cash)}</p>
            </div>
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 p-3">
              <p className="text-xs text-slate-500">GCash / Card</p>
              <p className="text-xl font-bold text-white">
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
                    <p className={`font-semibold text-white ${o.voided ? 'line-through' : ''}`}>
                      Order #{o.number} · {peso(o.total)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {format(o.timestamp, 'h:mm a')} · {o.cashier} · {o.orderType}
                      {o.table ? ` · Table ${o.table}` : ''} · {o.payment}
                      {o.voided ? ' · VOIDED' : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setReceipt(o)}
                      className="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-xs font-semibold text-white"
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
                <div className="flex justify-between text-sm font-bold">
                  <span>TOTAL</span>
                  <span>{peso(receipt.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid by {receipt.payment}</span>
                  <span>{receipt.tendered !== undefined ? peso(receipt.tendered) : ''}</span>
                </div>
                {receipt.change !== undefined && (
                  <div className="flex justify-between font-bold">
                    <span>Change</span>
                    <span>{peso(receipt.change)}</span>
                  </div>
                )}
              </div>
              <p className="text-center pt-2">Thank you! Please come again.</p>
            </div>
            <div className="flex gap-2 p-4 border-t border-slate-200">
              <button
                onClick={() => window.print()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-sm font-semibold"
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

      {shiftForm && (
        <ShiftEndForm
          date={date}
          inventory={shiftForm.snapshot.inventory}
          preparedBy={shiftForm.preparedBy}
          endedAt={shiftForm.snapshot.endedAt}
          carried={shiftForm.snapshot.carried}
          onClose={() => setShiftForm(null)}
        />
      )}
    </div>
  );
}
