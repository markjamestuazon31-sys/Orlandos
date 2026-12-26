import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import Chat from '../components/Chat';
import { CATEGORIES } from '../lib/menu';
import { POS_PRODUCTS } from '../lib/posMenu';
import { LOGO_SRC } from '../lib/logo';
import { customerDb, customerId, placeOrder, watch, type Msg, type OnlineOrder } from '../lib/onlineOrders';

// Per-gram fish has no fixed price: it is listed, and customers ask about it in the chat.
const PRODUCTS = POS_PRODUCTS.flatMap((p) => (p.sizes ? p.sizes.map((s) => s.product) : [p]));
const field = 'w-full border border-slate-600 rounded-xl px-3 py-2 bg-white';

const ICONS: Record<string, string> = { Breakfast: '🍳', 'Combo Meals': '🍱', Pork: '🥓', Beef: '🥩', Seafood: '🦐', Chicken: '🍗', Pancit: '🍜', Vegetables: '🥬', Snacks: '🍟', Rice: '🍚', Drinks: '🥤', Alcoholic: '🍺' };
const TABS = [['menu', '🍽️', 'Menu'], ['cart', '🛒', 'Cart'], ['orders', '🧾', 'Orders'], ['chat', '💬', 'Chat']] as const;
type Tab = (typeof TABS)[number][0];

export default function CustomerOrder() {
  const [uid, setUid] = useState('');
  const [error, setError] = useState('');
  const [cat, setCat] = useState(CATEGORIES[0]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<Tab>('menu');
  const [replies, setReplies] = useState(0);
  const [seen, setSeen] = useState(() => { try { return Number(localStorage.getItem('seenReplies')) || 0; } catch { return 0; } });
  const [b, setB] = useState({ name: '', phone: '', guests: 2, date: format(new Date(), 'yyyy-MM-dd'), time: '', note: '' });

  const [offline, setOffline] = useState('');
  const connect = () => {
    setOffline('');
    customerId().then(setUid).catch((e) => setOffline(e?.code ?? 'unknown'));
  };
  useEffect(connect, []);
  useEffect(() => {
    if (!uid) return;
    return watch<Record<string, OnlineOrder>>(customerDb, `onlineOrders/${uid}`, (v) => setOrders(Object.values(v ?? {}).reverse()));
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    return watch<Record<string, Msg>>(customerDb, `onlineChats/${uid}`, (v) => setReplies(Object.values(v ?? {}).filter((m) => m.from === 'cashier').length));
  }, [uid]);
  useEffect(() => {
    if (tab !== 'chat') return;
    setSeen(replies);
    try { localStorage.setItem('seenReplies', String(replies)); } catch { /* storage blocked */ }
  }, [tab, replies]);

  const items = PRODUCTS.filter((p) => cart[p.id]).map((p) => ({ productId: p.id, name: p.name, price: p.price, qty: cart[p.id] }));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const add = (id: string, n: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + n) }));

  async function submit() {
    if (!b.name.trim() || !b.phone.trim() || !b.date || !b.time || b.guests < 1)
      return setError('Please fill in your name, phone, number of persons, date and time.');
    if (b.time < '07:00' || new Date(`${b.date}T${b.time}`) < new Date())
      return setError('Choose a future time between 7:00 AM and midnight.');
    setBusy(true); setError('');
    try { await placeOrder(uid, b, items); setCart({}); setTab('orders'); }
    catch { setError('Not sent. Check your internet and try again.'); }
    setBusy(false);
  }

  const count = items.reduce((s, i) => s + i.qty, 0);
  const badges: Record<Tab, number> = { menu: 0, cart: count, orders: 0, chat: tab === 'chat' ? 0 : Math.max(0, replies - seen) };
  const card = 'bg-white rounded-2xl border border-slate-700';
  const main = 'flex-1 overflow-y-auto p-4';
  const stepper = (id: string, name: string) => (
    <div className="flex items-center justify-between gap-2">
      <button aria-label={`Remove one ${name}`} onClick={() => add(id, -1)} className="w-10 h-10 rounded-full bg-orange-100 text-xl">−</button>
      <b>{cart[id]}</b>
      <button aria-label={`Add one ${name}`} onClick={() => add(id, 1)} className="w-10 h-10 rounded-full bg-orange-600 text-white text-xl">+</button>
    </div>
  );

  return (
    <div className="h-dvh max-w-xl mx-auto flex flex-col bg-slate-900">
      <header className="shrink-0 flex items-center gap-3 px-4 py-3 bg-orange-600 text-white">
        <img src={LOGO_SRC} alt="" className="w-11 h-11 rounded-full bg-white" />
        <div className="leading-tight">
          <h1 className="font-display text-2xl uppercase m-0">Orlando&apos;s Grill</h1>
          <p className="text-xs m-0">{tab === 'chat' ? 'Chat with our cashier' : 'Open 7:00 AM to 12:00 midnight'}</p>
        </div>
      </header>

      {offline && (
        <div role="alert" className="shrink-0 flex items-center gap-2 px-4 py-2 bg-white">
          <p className="flex-1 text-sm text-red-300">Cannot connect ({offline})</p>
          <button onClick={connect} className="px-3 py-2 rounded-full bg-orange-600 text-white text-sm font-semibold">Try again</button>
        </div>
      )}

      {tab === 'menu' && (<>
        <nav className="shrink-0 flex gap-2 overflow-x-auto px-3 py-2 bg-white border-b border-slate-700 [scrollbar-width:none]">
          {CATEGORIES.map((c) => (
            <button key={c} onClick={() => setCat(c)} className={`shrink-0 w-20 py-2 rounded-2xl text-xs font-semibold ${c === cat ? 'bg-orange-600 text-white' : 'bg-orange-100'}`}>
              <span className="block text-2xl">{ICONS[c]}</span>{c}
            </button>
          ))}
        </nav>
        <main key={cat} className={main}>
          <h2 className="text-2xl mt-0">{cat}</h2>
          <ul className="grid grid-cols-2 gap-3 p-0 list-none">
            {PRODUCTS.filter((p) => p.category === cat).map((p) => (
              <li key={p.id} className={`${card} p-3 flex flex-col gap-2`}>
                <div className="h-20 rounded-xl bg-orange-100 flex items-center justify-center text-4xl">{ICONS[cat]}</div>
                <p className="m-0 flex-1 font-semibold leading-snug">{p.name}</p>
                <p className="m-0 font-bold text-orange-400">{p.variablePrice ? 'Price per gram' : `₱${p.price}`}</p>
                {p.variablePrice ? <button onClick={() => setTab('chat')} className="h-10 rounded-full bg-orange-100 font-semibold text-sm">Ask cashier</button>
                  : cart[p.id] ? stepper(p.id, p.name)
                  : <button onClick={() => add(p.id, 1)} className="h-10 rounded-full bg-orange-600 text-white font-bold">Add</button>}
              </li>
            ))}
          </ul>
        </main>
        {count > 0 && (
          <button onClick={() => setTab('cart')} className="shrink-0 mx-3 mb-2 flex justify-between px-5 py-3 rounded-full bg-orange-600 text-white font-bold">
            <span>View cart ({count})</span><span>₱{total}</span>
          </button>
        )}
      </>)}

      {tab === 'cart' && (
        <main className={`${main} space-y-3`}>
          <h2 className="text-2xl mt-0">Your cart</h2>
          {items.map((i) => (
            <div key={i.productId} className={`${card} p-3 flex items-center gap-3`}>
              <div className="flex-1 min-w-0"><p className="m-0 font-semibold">{i.name}</p><p className="m-0 text-orange-400">₱{i.qty * i.price}</p></div>
              <div className="w-32">{stepper(i.productId, i.name)}</div>
            </div>
          ))}
          {!items.length && <p className="text-sm">No food yet. You can still reserve a table.</p>}
          <p className="flex justify-between text-lg font-bold"><span>Total</span><span>₱{total}</span></p>
          <h2 className="text-2xl">Reservation details</h2>
          <input className={field} placeholder="Your name" maxLength={60} value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />
          <input className={field} placeholder="Phone number" type="tel" maxLength={20} value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} />
          <label className="block text-sm">Number of persons<input className={field} type="number" min={1} value={b.guests || ''} onChange={(e) => setB({ ...b, guests: Number(e.target.value) })} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block min-w-0 text-sm">Date<input className={field} type="date" min={format(new Date(), 'yyyy-MM-dd')} value={b.date} onChange={(e) => setB({ ...b, date: e.target.value })} /></label>
            <label className="block min-w-0 text-sm">Time<input className={field} type="time" value={b.time} onChange={(e) => setB({ ...b, time: e.target.value })} /></label>
          </div>
          <input className={field} placeholder="Note (optional)" maxLength={200} value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} />
          {error && <p role="alert" className="text-red-300">{error}</p>}
          <button disabled={!uid || busy} onClick={submit} className="w-full py-4 rounded-full bg-orange-600 text-white font-bold disabled:opacity-50">{busy ? 'Sending…' : 'Send to cashier'}</button>
        </main>
      )}

      {tab === 'orders' && (
        <main className={`${main} space-y-3`}>
          <h2 className="text-2xl mt-0">My orders</h2>
          {!orders.length && <p>No orders yet.</p>}
          {orders.map((o) => (
            <article key={o.id} className={`${card} p-4`}>
              <b className={o.status === 'approved' ? 'text-emerald-300' : o.status === 'declined' ? 'text-red-300' : 'text-amber-300'}>
                {o.status === 'pending' ? 'Waiting for cashier' : o.status === 'approved' ? 'Approved' : 'Declined'}
              </b>
              <p className="my-1 text-sm">{format(new Date(`${o.date}T${o.time}`), 'MMM d, h:mm a')} · {o.guests} persons</p>
              {o.items?.map((i) => <p key={i.productId} className="m-0 text-sm">{i.qty} × {i.name}</p>)}
              <p className="mb-0 font-bold">₱{o.total}</p>
            </article>
          ))}
        </main>
      )}

      {tab === 'chat' && (uid ? <Chat full database={customerDb} uid={uid} me="customer" /> : <main className={main}>Connecting…</main>)}

      <nav className="shrink-0 grid grid-cols-4 bg-white border-t border-slate-700 pb-[env(safe-area-inset-bottom)]">
        {TABS.map(([id, icon, label]) => (
          <button key={id} onClick={() => setTab(id)} className={`relative py-2 text-xs font-semibold ${tab === id ? 'text-orange-400' : 'text-slate-500'}`}>
            <span className="block text-xl">{icon}</span>{label}
            {badges[id] > 0 && <b className="absolute top-1 left-1/2 ml-2 px-1.5 rounded-full bg-red-600 text-white">{badges[id]}</b>}
          </button>
        ))}
      </nav>
    </div>
  );
}
