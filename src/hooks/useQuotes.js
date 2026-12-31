import { useEffect, useState } from 'react';

const KEY = 'mabourse-bourse-v1';
const TTL = 10 * 60 * 1000;

/**
 * Derniers cours de Casablanca et des actions étrangères suivies : { quotes, at, state } ; state : loading | ok | error.
 * Relus toutes les 10 min quand l'app est à l'écran ; sans réseau, les derniers cours connus restent affichés.
 */
export function useQuotes() {
  const [data, setData] = useState(() => {
    try {
      return { quotes: [], at: null, ...JSON.parse(localStorage.getItem(KEY)), state: 'loading' };
    } catch {
      return { quotes: [], at: null, state: 'loading' };
    }
  });

  useEffect(() => {
    let alive = true;
    let last = 0;
    const load = async () => {
      if (document.visibilityState === 'hidden' || Date.now() - last < TTL) return;
      last = Date.now();
      try {
        const r = await fetch('/api/bourse');
        const d = await r.json();
        if (!d.ok || !d.quotes?.length) throw new Error(d.error);
        if (!alive) return;
        setData((p) => {
          // Action étrangère absente de cette lecture : son dernier cours connu est gardé
          const names = new Set(d.quotes.map((q) => q.name));
          const quotes = [...d.quotes, ...p.quotes.filter((q) => q.market && !names.has(q.name))];
          try {
            localStorage.setItem(KEY, JSON.stringify({ quotes, at: d.at }));
          } catch {
            /* stockage indisponible */
          }
          return { quotes, at: d.at, state: 'ok' };
        });
      } catch {
        last = Date.now() - TTL + 60000; // nouvel essai possible dans une minute
        if (alive) setData((p) => (p.state === 'ok' ? p : { ...p, state: 'error' }));
      }
    };
    load();
    const timer = setInterval(load, 60000);
    document.addEventListener('visibilitychange', load);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
    };
  }, []);
  return data;
}
