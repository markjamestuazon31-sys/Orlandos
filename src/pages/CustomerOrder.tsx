import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import Chat from '../components/Chat';
import { CATEGORIES } from '../lib/menu';
import { POS_PRODUCTS } from '../lib/posMenu';
import { LOGO_SRC } from '../lib/logo';
import { customerDb, customerId, placeOrder, watch, type OnlineOrder } from '../lib/onlineOrders';

// Per-gram fish has no fixed price: it is listed, and customers ask about it in the chat.
const PRODUCTS = POS_PRODUCTS.flatMap((p) => (p.sizes ? p.sizes.map((s) => s.product) : [p]));
const field = 'w-full border border-slate-600 rounded-xl px-3 py-2 bg-white';

export default function CustomerOrder() {
  const [uid, setUid] = useState('');
  const [error, setError] = useState('');
  const [cat, setCat] = useState(CATEGORIES[0]);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [busy, setBusy] = useState(false);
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

  const items = PRODUCTS.filter((p) => cart[p.id]).map((p) => ({ productId: p.id, name: p.name, price: p.price, qty: cart[p.id] }));
  const total = items.reduce((s, i) => s + i.qty * i.price, 0);
  const add = (id: string, n: number) => setCart((c) => ({ ...c, [id]: Math.max(0, (c[id] ?? 0) + n) }));

  async function submit() {
    if (!b.name.trim() || !b.phone.trim() || !b.date || !b.time || b.guests < 1)
      return setError('Please fill in your name, phone, number of persons, date and time.');
    if (b.time < '07:00' || new Date(`${b.date}T${b.time}`) < new Date())
      return setError('Choose a future time between 7:00 AM and midnight.');
    setBusy(true); setError('');
    try { await placeOrder(uid, b, items); setCart({}); }
    catch { setError('Not sent. Check your internet and try again.'); }
    setBusy(false);
  }

  return (
    <div className="max-w-xl mx-auto p-4 pb-24 space-y-5">
      <header className="flex items-center gap-3">
        <img src={LOGO_SRC} alt="" className="w-14 h-14 rounded-full" />
        <div><h2 className="text-3xl uppercase">Orlando&apos;s Grill</h2><p className="text-sm text-slate-400">Open 7:00 AM to 12:00 midnight</p></div>
      </header>

      {offline && (
        <div role="alert" className="p-3 rounded-xl bg-white border border-slate-600 space-y-2">
          <p className="text-red-300 font-semibold">Cannot connect. Check your internet, or open this page in Chrome.</p>
          <p className="text-xs text-slate-500">Code: {offline}</p>
          <button onClick={connect} className="px-4 py-2 rounded-xl bg-orange-600 text-white font-semibold">Try again</button>
        </div>
      )}

      {orders.map((o) => (
        <p key={o.id} className="p-3 rounded-xl bg-white border border-slate-600">
          {o.date} {o.time}, {o.guests} persons, ₱{o.total}: <b>{o.status === 'pending' ? 'waiting for cashier' : o.status}</b>
        </p>
      ))}

      <nav className="flex gap-2 overflow-x-auto sticky top-0 z-10 -mx-4 px-4 py-3 bg-slate-900 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => setCat(c)} className={`shrink-0 px-4 py-2 rounded-full font-semibold text-sm ${c === cat ? 'bg-orange-600 text-white' : 'bg-white'}`}>{c}</button>
        ))}
      </nav>
      <ul className="bg-white rounded-2xl divide-y divide-slate-700">
        {PRODUCTS.filter((p) => p.category === cat).map((p) => (
          <li key={p.id} className="flex items-center gap-3 p-3">
            <div className="flex-1 min-w-0"><p className="font-semibold">{p.name}</p><p className="text-orange-400">{p.variablePrice ? 'Price per gram' : `₱${p.price}`}</p></div>
            {p.variablePrice ? <a href="#chat" className="px-4 py-2 rounded-full bg-orange-100 font-semibold text-sm">Ask cashier</a> : cart[p.id] ? (<>
              <button aria-label={`Remove one ${p.name}`} onClick={() => add(p.id, -1)} className="w-10 h-10 rounded-full bg-orange-100">−</button>
              <span>{cart[p.id]}</span>
              <button aria-label={`Add one ${p.name}`} onClick={() => add(p.id, 1)} className="w-10 h-10 rounded-full bg-orange-600 text-white">+</button>
            </>) : <button onClick={() => add(p.id, 1)} className="px-4 py-2 rounded-full bg-orange-100 font-semibold text-sm">Add to cart</button>}
          </li>
        ))}
      </ul>

      <section id="cart" className="space-y-2 scroll-mt-20">
        <h2 className="text-2xl">Your cart and reservation</h2>
        {items.map((i) => <p key={i.productId} className="flex justify-between"><span>{i.qty} × {i.name}</span><span>₱{i.qty * i.price}</span></p>)}
        <p className="font-bold">Total: ₱{total}{!items.length && ' (you can also reserve without ordering food)'}</p>
        <input className={field} placeholder="Your name" maxLength={60} value={b.name} onChange={(e) => setB({ ...b, name: e.target.value })} />
        <input className={field} placeholder="Phone number" type="tel" maxLength={20} value={b.phone} onChange={(e) => setB({ ...b, phone: e.target.value })} />
        <label className="block text-sm">Number of persons<input className={field} type="number" min={1} value={b.guests || ''} onChange={(e) => setB({ ...b, guests: Number(e.target.value) })} /></label>
        <label className="block text-sm">Date<input className={field} type="date" min={format(new Date(), 'yyyy-MM-dd')} value={b.date} onChange={(e) => setB({ ...b, date: e.target.value })} /></label>
        <label className="block text-sm">Time<input className={field} type="time" value={b.time} onChange={(e) => setB({ ...b, time: e.target.value })} /></label>
        <input className={field} placeholder="Note (optional)" maxLength={200} value={b.note} onChange={(e) => setB({ ...b, note: e.target.value })} />
        {error && <p role="alert" className="text-red-300">{error}</p>}
        <button disabled={!uid || busy} onClick={submit} className="w-full py-3 rounded-xl bg-orange-600 text-white font-bold disabled:opacity-50">{busy ? 'Sending…' : 'Send to cashier'}</button>
      </section>

      {uid && <section id="chat" className="space-y-2 scroll-mt-20"><h2 className="text-2xl">Message the cashier</h2><Chat database={customerDb} uid={uid} me="customer" /></section>}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-white border-t border-slate-600 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <div className="max-w-xl mx-auto flex gap-2">
          <a href="#cart" className="flex-1 text-center py-3 rounded-xl bg-orange-600 text-white font-bold">View cart · ₱{total}</a>
          <a href="#chat" className="px-4 py-3 rounded-xl bg-orange-100 font-semibold">Message</a>
        </div>
      </div>
    </div>
  );
}
