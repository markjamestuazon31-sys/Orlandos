import { useEffect, useRef, useState } from 'react';
import type { Database } from 'firebase/database';
import { format } from 'date-fns';
import { sendMsg, watch, type Msg } from '../lib/onlineOrders';

export default function Chat({ database, uid, me, full }: { database: Database; uid: string; me: Msg['from']; full?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => watch<Record<string, Msg>>(database, `onlineChats/${uid}`, (v) => setMsgs(Object.values(v ?? {}))), [database, uid]);
  // Always show the newest message.
  useEffect(() => { list.current?.scrollTo(0, list.current.scrollHeight); }, [msgs]);
  async function send(value = text) {
    if (!value.trim()) return;
    try { await sendMsg(database, uid, me, value); setText(''); } catch { alert('Message not sent. Check your internet.'); }
  }
  return (
    <div className={full ? 'flex-1 min-h-0 flex flex-col' : 'flex flex-col gap-2'}>
      <div ref={list} className={`overflow-y-auto space-y-3 ${full ? 'flex-1 p-4' : 'max-h-72'}`}>
        {!msgs.length && <p className="text-center text-sm text-slate-500">No messages yet. Say hello!</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`w-fit max-w-[80%] ${m.from === me ? 'ml-auto text-right' : ''}`}>
            <p className={`px-4 py-2 rounded-2xl text-left break-words ${m.from === me ? 'bg-orange-600 text-white rounded-br-md' : 'bg-white border border-slate-700 rounded-bl-md'}`}>{m.text}</p>
            <span className="text-[11px] text-slate-500">{format(m.at, 'MMM d, h:mm a')}</span>
          </div>
        ))}
      </div>
      {full && me === 'customer' && (
        <div className="shrink-0 flex gap-2 overflow-x-auto px-3 py-2 [scrollbar-width:none]">
          {['Is my order confirmed?', 'How much per gram today?', 'I will be late.'].map((q) => (
            <button key={q} onClick={() => send(q)} className="shrink-0 px-3 py-2 rounded-full bg-orange-100 text-sm">{q}</button>
          ))}
        </div>
      )}
      <div className={`shrink-0 flex gap-2 ${full ? 'p-3 bg-white border-t border-slate-700' : ''}`}>
        <input className="flex-1 min-w-0 border border-slate-600 rounded-full px-4 py-3 bg-white" placeholder="Type a message" maxLength={500} value={text}
          onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button onClick={() => send()} className="px-5 rounded-full bg-orange-600 text-white font-semibold">Send</button>
      </div>
    </div>
  );
}
