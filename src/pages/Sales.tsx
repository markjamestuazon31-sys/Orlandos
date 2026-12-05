import { useEffect, useMemo, useState } from 'react';
import { ShoppingCart, Search, Download, ChevronDown, RefreshCw } from 'lucide-react';
import { endOfMonth, format, startOfMonth, subDays } from 'date-fns';
import { getTodayDate } from '../lib/dailyService';
import { getOrdersInRange } from '../lib/posService';
import type { Order, PaymentMethod } from '../types';

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d: Date) => format(d, 'yyyy-MM-dd');

type Preset = 'today' | 'yesterday' | 'week' | 'month' | 'custom';

export default function Sales() {
  const today = getTodayDate();
  const [preset, setPreset] = useState<Preset>('today');
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [payFilter, setPayFilter] = useState<'All' | PaymentMethod>('All');
  const [showVoided, setShowVoided] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  const choose = (p: Preset) => {
    const now = new Date(today + 'T00:00:00');
    setPreset(p);
    if (p === 'today') {
      setFrom(today);
      setTo(today);
    } else if (p === 'yesterday') {
      const y = fmt(subDays(now, 1));
      setFrom(y);
      setTo(y);
    } else if (p === 'week') {
      setFrom(fmt(subDays(now, 6)));
      setTo(today);
    } else if (p === 'month') {
      setFrom(fmt(startOfMonth(now)));
      setTo(fmt(endOfMonth(now)) > today ? today : fmt(endOfMonth(now)));
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    getOrdersInRange(from, to)
      .then((list) => {
        if (!cancelled) setOrders(list);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load sales. Check your connection and try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [from, to, reload]);

  const valid = useMemo(() => orders.filter((o) => !o.voided && !o.ownerCharge), [orders]); // owner orders are not sales

  const summary = useMemo(() => {
    const total = valid.reduce((n, o) => n + o.total, 0);
    const discount = valid.reduce((n, o) => n + (o.discount || 0), 0);
    const items = valid.reduce((n, o) => n + o.lines.reduce((m, l) => m + l.quantity, 0), 0);
    const byPay: Record<string, number> = { Cash: 0, GCash: 0, Card: 0 };
    valid.forEach((o) => {
      byPay[o.payment] = (byPay[o.payment] || 0) + o.total;
    });
    // best sellers
    const top: Record<string, { name: string; qty: number; amount: number }> = {};
    valid.forEach((o) =>
      o.lines.forEach((l) => {
        const key = l.productId;
        top[key] = top[key] || { name: l.name.replace(/\s*\(\d+(\.\d+)?g\)$/, ''), qty: 0, amount: 0 };
        top[key].qty += l.quantity;
        top[key].amount += l.total;
      })
    );
    const best = Object.values(top)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
    return { total, discount, items, byPay, best, count: valid.length };
  }, [valid]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (!showVoided && o.voided) return false;
      if (payFilter !== 'All' && o.payment !== payFilter) return false;
      if (!q) return true;
      return (
        String(o.number).includes(q) ||
        (o.table ?? '').toLowerCase().includes(q) ||
        o.cashier.toLowerCase().includes(q) ||
        o.lines.some((l) => l.name.toLowerCase().includes(q))
      );
    });
  }, [orders, search, payFilter, showVoided]);

  const downloadCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = [
      ['Date', 'Time', 'Order #', 'Table', 'Type', 'Cashier', 'Items', 'Subtotal', 'Discount', 'Total', 'Payment', 'Status'],
      ...shown.map((o) => [
        o.date,
        format(o.timestamp, 'h:mm a'),
        o.number,
        o.table ?? '',
        o.orderType,
        o.cashier,
        o.lines.map((l) => `${l.quantity} x ${l.name}`).join('; '),
        o.subtotal,
        o.discount || 0,
        o.total,
        o.payment,
        o.voided ? 'VOIDED' : o.ownerCharge ? 'Owner (not sale)' : 'Paid',
      ]),
    ];
    const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales_${from}_to_${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const presets: { id: Preset; label: string }[] = [
    { id: 'today', label: 'Today' },
    { id: 'yesterday', label: 'Yesterday' },
    { id: 'week', label: 'Last 7 days' },
    { id: 'month', label: 'This month' },
  ];

  const dateBox =
    'h-11 px-3 bg-slate-800 border border-slate-700 rounded-xl text-sm text-[#2b1a0e] focus:outline-none focus:ring-2 focus:ring-orange-500/50';

  return (
    <div className="space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h2 className="text-4xl font-bold text-[#2b1a0e] flex items-center gap-2">
            <ShoppingCart className="w-7 h-7 text-orange-400" />
            Sales
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            All sales from the POS. {from === to ? from : `${from} to ${to}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {presets.map((p) => (
            <button
              key={p.id}
              onClick={() => choose(p.id)}
              className={`px-4 min-h-[44px] rounded-full text-sm font-semibold border ${
                preset === p.id
                  ? 'bg-emerald-500 border-emerald-500 text-emerald-950'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:border-orange-500/50'
              }`}
            >
              {p.label}
            </button>
          ))}
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              setPreset('custom');
              setFrom(e.target.value);
            }}
            className={dateBox}
          />
          <span className="text-slate-500 text-sm">to</span>
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setPreset('custom');
              setTo(e.target.value);
            }}
            className={dateBox}
          />
          <button
            onClick={() => setReload((n) => n + 1)}
            aria-label="Refresh"
            className="w-11 h-11 flex items-center justify-center rounded-xl bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-red-300 bg-red-500/10 rounded-xl px-4 py-2">{error}</p>}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs text-slate-400">Total sales</p>
          <p className="text-3xl font-bold text-orange-300 mt-1">{peso(summary.total)}</p>
        </div>
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs text-slate-400">Orders</p>
          <p className="text-3xl font-bold text-[#2b1a0e] mt-1">{summary.count}</p>
          <p className="text-xs text-slate-500 mt-1">{summary.items} items sold</p>
        </div>
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs text-slate-400">Average order</p>
          <p className="text-3xl font-bold text-[#2b1a0e] mt-1">
            {peso(summary.count ? summary.total / summary.count : 0)}
          </p>
          <p className="text-xs text-slate-500 mt-1">Discounts given {peso(summary.discount)}</p>
        </div>
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4 space-y-1">
          <p className="text-xs text-slate-400">By payment</p>
          {(['Cash', 'GCash', 'Card'] as const).map((m) => (
            <div key={m} className="flex justify-between text-sm">
              <span className="text-slate-300">{m}</span>
              <span className="font-semibold text-[#2b1a0e]">{peso(summary.byPay[m] || 0)}</span>
            </div>
          ))}
        </div>
      </div>

      {summary.best.length > 0 && (
        <div className="rounded-2xl bg-slate-800 border border-slate-700 p-4">
          <p className="text-xs text-slate-400 mb-2">Best sellers</p>
          <div className="flex flex-wrap gap-2">
            {summary.best.map((b) => (
              <span key={b.name} className="px-3 py-1.5 rounded-xl bg-slate-900 text-sm text-slate-200">
                {b.name} <b className="text-orange-300">×{b.qty}</b>{' '}
                <span className="text-slate-500">{peso(b.amount)}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input
            type="text"
            placeholder="Search order #, table, cashier or item..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 h-12 bg-slate-800 border border-slate-700 rounded-2xl text-[15px] text-[#2b1a0e] placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50"
          />
        </div>
        <select
          value={payFilter}
          onChange={(e) => setPayFilter(e.target.value as 'All' | PaymentMethod)}
          className="h-12 px-4 bg-slate-800 border border-slate-700 rounded-2xl text-sm text-[#2b1a0e]"
        >
          <option value="All">All payments</option>
          <option value="Cash">Cash</option>
          <option value="GCash">GCash</option>
          <option value="Card">Card</option>
        </select>
        <label className="flex items-center gap-2 px-4 h-12 rounded-2xl bg-slate-800 border border-slate-700 text-sm text-slate-300 cursor-pointer">
          <input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} />
          Show voided
        </label>
        <button
          onClick={downloadCsv}
          disabled={shown.length === 0}
          className="flex items-center justify-center gap-2 px-5 h-12 rounded-2xl bg-slate-800 border border-slate-700 hover:bg-slate-700 text-sm font-semibold text-[#2b1a0e] disabled:opacity-40"
        >
          <Download className="w-4 h-4" />
          CSV
        </button>
      </div>

      <div className="rounded-2xl border border-slate-700 bg-slate-800 overflow-hidden">
        <div className="hidden md:grid grid-cols-[70px_150px_1fr_110px_110px_110px_32px] gap-3 px-4 py-2.5 bg-slate-700/40 text-xs font-semibold text-slate-400">
          <span>Order</span>
          <span>Date / time</span>
          <span>Items</span>
          <span>Cashier</span>
          <span className="text-right">Discount</span>
          <span className="text-right">Total</span>
          <span />
        </div>
        {loading ? (
          <p className="text-center text-slate-400 py-10">Loading sales...</p>
        ) : shown.length === 0 ? (
          <p className="text-center text-slate-500 py-10">No sales found for this period.</p>
        ) : (
          shown.map((o) => {
            const open = openId === o.id;
            return (
              <div key={`${o.date}-${o.id}`} className="border-t border-slate-700/60">
                <button
                  onClick={() => setOpenId(open ? null : o.id)}
                  className="w-full text-left grid grid-cols-[1fr_auto] md:grid-cols-[70px_150px_1fr_110px_110px_110px_32px] gap-x-3 gap-y-1 items-center px-4 py-3 hover:bg-slate-700/30"
                >
                  <span className="font-bold text-[#2b1a0e]">
                    #{o.number}
                    {o.voided && (
                      <span className="ml-2 text-[10px] font-bold text-red-300 bg-red-500/20 px-1.5 py-0.5 rounded">
                        VOID
                      </span>
                    )}
                    {o.ownerCharge && (
                      <span className="ml-2 text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                        OWNER
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-slate-300 order-3 md:order-none">
                    {o.date} · {format(o.timestamp, 'h:mm a')}
                    {o.table ? ` · Table ${o.table}` : ` · ${o.orderType}`}
                  </span>
                  <span className="text-sm text-slate-400 truncate order-4 md:order-none col-span-2 md:col-span-1">
                    {o.lines.map((l) => `${l.quantity} ${l.name}`).join(', ')}
                  </span>
                  <span className="hidden md:block text-sm text-slate-300 truncate">{o.cashier}</span>
                  <span className="hidden md:block text-sm text-right text-slate-400">
                    {o.discount ? `−${peso(o.discount)}` : ''}
                  </span>
                  <span
                    className={`text-right font-bold order-2 md:order-none ${
                      o.voided ? 'text-slate-500 line-through' : 'text-orange-300'
                    }`}
                  >
                    {peso(o.total)}
                  </span>
                  <ChevronDown
                    className={`hidden md:block w-4 h-4 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`}
                  />
                </button>
                {open && (
                  <div className="px-4 pb-4 pt-1 bg-slate-900/40 text-sm">
                    <ul className="space-y-1">
                      {o.lines.map((l, i) => (
                        <li key={i} className="flex justify-between gap-3">
                          <span className="text-slate-200">
                            {l.quantity} × {l.name}{' '}
                            <span className="text-slate-500">@ {peso(l.unitPrice)}</span>
                          </span>
                          <span className="text-slate-300">{peso(l.total)}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 pt-2 border-t border-slate-700/60 space-y-0.5 text-slate-400">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{peso(o.subtotal)}</span>
                      </div>
                      {o.discount > 0 && (
                        <div className="flex justify-between text-emerald-400">
                          <span>Discount {o.discountNote ? `(${o.discountNote})` : ''}</span>
                          <span>−{peso(o.discount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between font-bold text-[#2b1a0e]">
                        <span>
                          Total · {o.payment} · {o.orderType} · {o.cashier}
                        </span>
                        <span>{peso(o.total)}</span>
                      </div>
                      {o.payment === 'Cash' && o.tendered !== undefined && (
                        <div className="flex justify-between">
                          <span>Cash received / change</span>
                          <span>
                            {peso(o.tendered)} / {peso(o.change ?? 0)}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
