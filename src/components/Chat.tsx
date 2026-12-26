import { useEffect, useState } from 'react';
import type { Database } from 'firebase/database';
import { sendMsg, watch, type Msg } from '../lib/onlineOrders';

export default function Chat({ database, uid, me }: { database: Database; uid: string; me: Msg['from'] }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  useEffect(() => watch<Record<string, Msg>>(database, `onlineChats/${uid}`, (v) => setMsgs(Object.values(v ?? {}))), [database, uid]);
  async function send() {
    if (!text.trim()) return;
    try { await sendMsg(database, uid, me, text); setText(''); } catch { alert('Message not sent. Check your internet.'); }
  }
  return (
    <div className="space-y-2">
      <div className="max-h-60 overflow-y-auto space-y-1">
        {msgs.map((m, i) => (
          <p key={i} className={`w-fit max-w-[85%] px-3 py-2 rounded-2xl text-sm break-words ${m.from === me ? 'ml-auto bg-orange-600 text-white' : 'bg-orange-100'}`}>{m.text}</p>
        ))}
      </div>
      <div className="flex gap-2">
        <input className="flex-1 min-w-0 border border-slate-600 rounded-xl px-3 py-2 bg-white" placeholder="Type a message" value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button onClick={send} className="px-4 rounded-xl bg-orange-600 text-white font-semibold">Send</button>
      </div>
    </div>
  );
}
