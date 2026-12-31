import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

const KEY = 'mabourse-bourse-v1';
const LIVE = 30 * 1000;
const CLOSED = 10 * 60 * 1000;

/** Bourses de Casablanca et de Paris ouvertes (marge comprise) : du lundi au vendredi, de 8 h à 18 h au Maroc. */
export function marketOpen(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const hour = Number(get('hour'));
  return !['Sat', 'Sun'].includes(get('weekday')) && hour >= 8 && hour < 18;
}

/**
 * Derniers cours de Casablanca et des actions étrangères suivies : { quotes, at, state, reload } ; state : loading | ok | error.
 * Quand l'app est à l'écran, relus toutes les 30 s aux heures de bourse, toutes les 10 min sinon, et dès le retour sur l'app ; sans réseau, les derniers cours connus restent affichés.
 */
export function useQuotes() {
  const [data, setData] = useState(() => {
    try {
      return { quotes: [], at: null, ...JSON.parse(localStorage.getItem(KEY)), state: 'loading' };
    } catch {
      return { quotes: [], at: null, state: 'loading' };
    }
  });

  const loader = useRef(null);
  const reload = useCallback(() => loader.current?.(), []);

  useEffect(() => {
    let alive = true;
    let last = 0;
    let busy = false;
    const load = async () => {
      if (busy) return;
      busy = true;
      last = Date.now();
      try {
        const r = await fetch('/api/bourse');
        const d = await r.json();
        if (!d.ok || !d.quotes?.length) throw new Error(d.error);
        if (!alive) return;
        setData((p) => {
          // Action étrangère absente de cette lecture : son dernier cours connu est gardé
          const names = new Set(d.quotes.map((q) => q.name));
          const read = [...d.quotes, ...p.quotes.filter((q) => q.market && !names.has(q.name))];
          // Aucun cours n'a bougé : même tableau, pour ne pas recalculer tout le patrimoine
          const quotes = JSON.stringify(read) === JSON.stringify(p.quotes) ? p.quotes : read;
          try {
            localStorage.setItem(KEY, JSON.stringify({ quotes, at: d.at }));
          } catch {
            /* stockage indisponible */
          }
          return { quotes, at: d.at, state: 'ok' };
        });
      } catch {
        if (alive) setData((p) => ({ ...p, state: 'error' }));
      } finally {
        busy = false;
      }
    };
    loader.current = load;
    const visible = () => document.visibilityState !== 'hidden';
    const tick = () => visible() && Date.now() - last >= (marketOpen() ? LIVE : CLOSED) - 500 && load();
    const back = () => visible() && Date.now() - last >= LIVE && load();
    load();
    const timer = setInterval(tick, LIVE);
    document.addEventListener('visibilitychange', back);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);
  return useMemo(() => ({ ...data, reload }), [data, reload]);
}
