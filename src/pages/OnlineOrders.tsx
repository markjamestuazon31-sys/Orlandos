import { useState } from 'react';
import Chat from '../components/Chat';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/authContext';
import { useInbox } from '../lib/useInbox';
import { decide, type OnlineOrder } from '../lib/onlineOrders';

// On your own computer the address is "localhost", which customers cannot open,
// so the public website address is used instead. It works after you deploy.
const local = ['localhost', '127.0.0.1'].includes(window.location.hostname) || /^(192\.168|10)\./.test(window.location.hostname);
const LINK = `${local ? 'https://orlandos-grill-tracker.web.app' : window.location.origin}/order`;

function CustomerLink() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(LINK);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { alert(`Copy this link: ${LINK}`); }
  }
  const btn = 'px-4 py-2 rounded-xl font-semibold';
  return (
    <div className="bg-white rounded-2xl border border-slate-600 p-4 space-y-2">
      <p className="font-bold">Customer order link</p>
      <input readOnly aria-label="Customer order link" value={LINK} onFocus={(e) => e.target.select()} className="w-full border border-slate-600 rounded-xl px-3 py-2 bg-white text-sm" />
      <div className="flex flex-wrap gap-2">
        <button onClick={copy} className={`${btn} bg-orange-600 text-white`}>{copied ? 'Copied!' : 'Copy link'}</button>
        {'share' in navigator && <button onClick={() => navigator.share({ title: "Orlando's Grill menu", url: LINK }).catch(() => {})} className={`${btn} bg-orange-100`}>Share</button>}
        <a href="/order" target="_blank" rel="noreferrer" className={`${btn} bg-orange-100`}>Preview menu</a>
      </div>
      {local && <p className="text-sm text-red-300">You are on your own computer. Customers can open this link only after you deploy the website.</p>}
    </div>
  );
}

export default function OnlineOrders() {
  const { user } = useAuth();
  const { orders, chats } = useInbox();
  const [open, setOpen] = useState('');
  const act = (o: OnlineOrder, s: 'approved' | 'declined') =>
    decide(o, s, user?.email ?? 'Cashier').catch(() => alert('Could not save. Check Open Tables, then message the customer.'));
  const nameOf = (uid: string) => orders.find((o) => o.uid === uid)?.name ?? `Customer ${uid.slice(0, 4)}`;
  return (
    <div className="grid lg:grid-cols-2 gap-5 items-start">
      <section className="space-y-3">
        <h2 className="text-2xl">Online orders and reservations</h2>
        <CustomerLink />
        {!orders.length && <p>No orders yet. Send customers the link above.</p>}
        {orders.map((o) => (
          <article key={o.id} className="bg-white rounded-2xl border border-slate-600 p-4 space-y-2">
            <p className="font-bold">{o.name}, {o.guests} persons, {o.date} {o.time}</p>
            <p className="text-sm">{o.phone} {o.note}</p>
            {o.items?.map((i) => <p key={i.productId} className="text-sm">{i.qty} × {i.name}</p>)}
            <p>Total ₱{o.total} ({o.status})</p>
            <div className="flex gap-2">
              {o.status === 'pending' && <>
                <button onClick={() => act(o, 'approved')} className="px-4 py-2 rounded-xl bg-emerald-400 text-white font-semibold">Approve</button>
                <button onClick={() => act(o, 'declined')} className="px-4 py-2 rounded-xl bg-red-400 text-white font-semibold">Decline</button>
              </>}
              <button onClick={() => setOpen(o.uid)} className="px-4 py-2 rounded-xl bg-orange-100 font-semibold">Message</button>
            </div>
          </article>
        ))}
      </section>
      <section className="space-y-3 lg:sticky lg:top-4">
        <h2 className="text-2xl">Messages</h2>
        {chats.map((c) => (
          <button key={c.uid} onClick={() => setOpen(c.uid)} className="block w-full text-left bg-white rounded-xl p-3">
            <b>{nameOf(c.uid)}</b>{c.last.from === 'customer' && ' (needs reply)'}<span className="block truncate text-sm">{c.last.text}</span>
          </button>
        ))}
        {open && <><p className="font-bold">{nameOf(open)}</p><Chat key={open} database={db} uid={open} me="cashier" /></>}
      </section>
    </div>
  );
}
