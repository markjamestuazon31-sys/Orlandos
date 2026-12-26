import { useEffect, useRef, useState } from 'react';
import { db } from './firebase';
import { watch, type Msg, type OnlineOrder } from './onlineOrders';

type Tree<T> = Record<string, Record<string, T>>;

export function useInbox() {
  const [orders, setOrders] = useState<OnlineOrder[]>([]);
  const [chats, setChats] = useState<{ uid: string; last: Msg }[]>([]);
  useEffect(() => watch<Tree<OnlineOrder>>(db, 'onlineOrders', (v) =>
    setOrders(Object.values(v ?? {}).flatMap((o) => Object.values(o)).sort((a, b) => b.createdAt - a.createdAt))), []);
  useEffect(() => watch<Tree<Msg>>(db, 'onlineChats', (v) =>
    setChats(Object.entries(v ?? {}).map(([uid, m]) => ({ uid, last: Object.values(m).at(-1) as Msg })).sort((a, b) => b.last.at - a.last.at))), []);
  const waiting = orders.filter((o) => o.status === 'pending').length + chats.filter((c) => c.last.from === 'customer').length;
  return { orders, chats, waiting };
}

/** Beeps when something new is waiting (the cashier app must be open). */
export function useAlertSound(waiting: number) {
  const before = useRef(0);
  useEffect(() => {
    if (waiting > before.current) {
      try {
        const a = new AudioContext();
        const o = a.createOscillator();
        o.frequency.value = 880; o.connect(a.destination); o.start(); o.stop(a.currentTime + 0.4);
        o.onended = () => a.close();
      } catch { /* sound blocked by browser */ }
    }
    before.current = waiting;
  }, [waiting]);
}
