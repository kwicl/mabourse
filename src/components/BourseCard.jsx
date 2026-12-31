import { ArrowUpRight, CandlestickChart, TriangleAlert } from 'lucide-react';
import Amount from './ui/Amount';
import DayChange from './wealth/DayChange';
import { useFinance } from '../context/FinanceContext';
import { useInvestments } from '../hooks/useInvestments';
import { navigate } from '../hooks/useHashRoute';
import { money, pct } from '../utils/format';

// Décor : chandeliers [bas, hauteur, hausse] en % de la case ; ils ne représentent aucun cours réel
const CANDLES = [[18, 20, 1], [26, 16, 0], [22, 24, 1], [34, 18, 1], [30, 20, 0], [28, 26, 1], [42, 18, 1], [38, 20, 0], [40, 28, 1], [54, 16, 1], [48, 20, 0], [52, 28, 1], [64, 20, 1], [62, 16, 0], [66, 26, 1]];

const price = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const moment = (iso) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Actions étrangères suivies mais pas encore achetées : affichées pour leur cours seul. */
export const followed = (stocks, quotes) =>
  quotes.filter((q) => q.market && !stocks.some((s) => s.quote?.name === q.name)).map((q) => ({ id: `q-${q.name}`, name: q.name, price: q.price, change: q.change, quote: q }));

/** Actions étrangères (cours d'une autre place que Casablanca) et actions marocaines, comptées à part. */
export const splitStocks = (stocks) => ({ local: stocks.filter((s) => !s.quote?.market), foreign: stocks.filter((s) => s.quote?.market) });

/** Totaux des actions dont la plus-value est calculable, et celles qui attendent un nombre de titres. */
export function stockTotals(stocks) {
  const ready = stocks.filter((s) => s.ready);
  const value = ready.reduce((s, p) => s + p.value, 0);
  const cost = ready.reduce((s, p) => s + p.cost, 0);
  const day = ready.reduce((s, p) => s + p.day, 0);
  // Variation du jour de l'ensemble, rapportée à la valeur de la veille
  const dayPct = value - day > 0 ? (day / (value - day)) * 100 : 0;
  return { ready, value, cost, day, dayPct, gain: value - cost, missing: stocks.filter((s) => !s.ready) };
}

/**
 * Case de l'accueil et du patrimoine : plus-value des actions de Casablanca, celle des actions internationales à part,
 * sur fond de chandeliers, avec un bandeau de cours. `onOpen` : remplace l'ouverture de la page Patrimoine.
 */
export default function BourseCard({ hidden, action, onOpen, className = '' }) {
  const { bourse } = useFinance();
  const { stocks } = useInvestments();
  if (!stocks.length) return null;
  const { local, foreign } = splitStocks(stocks);
  const { ready, value, cost, gain, day, dayPct } = stockTotals(local);
  const abroad = stockTotals(foreign);
  const missing = stocks.filter((s) => !s.ready);
  const tape = [...stocks.filter((s) => s.quote), ...followed(stocks, bourse.quotes)];
  const up = gain >= 0;
  const tone = up ? 'success' : 'error';
  const open = () => {
    if (onOpen) return onOpen();
    try {
      localStorage.setItem('mabourse-wealth-tab', 'markets');
    } catch {
      /* stockage indisponible */
    }
    return navigate('wealth');
  };
  return (
    <div className={`glass glass-hover animate-fade-up relative flex min-w-0 flex-col overflow-hidden p-5 sm:p-6 ${className}`}>
      <div
        className="pointer-events-none absolute inset-0 rounded-[inherit] border"
        style={{ borderColor: `rgb(var(--${tone}) / 0.55)`, background: `linear-gradient(140deg, rgb(var(--${tone}) / 0.3), rgb(var(--${tone}) / 0.06) 65%)` }}
      />
      <div className="pointer-events-none absolute inset-x-4 bottom-10 top-10 flex items-stretch gap-[2%] opacity-20" aria-hidden="true">
        {CANDLES.map(([low, height, rise], i) => (
          <span key={i} className="relative flex-1">
            <span
              className="bourse-candle absolute inset-x-0"
              style={{ bottom: `${low}%`, height: `${height}%`, color: `rgb(var(--${rise ? 'success' : 'error'}))`, animationDelay: `${-i * 0.37}s`, animationDuration: `${2.4 + (i % 4) * 0.5}s` }}
            />
          </span>
        ))}
      </div>

      <div className="relative flex items-center justify-between gap-2">
        <span className="label flex min-w-0 items-center gap-2">
          <span className={`bourse-live h-2 w-2 shrink-0 rounded-full ${bourse.state === 'error' ? 'bg-warning' : 'bg-success'}`} />
          <span className="truncate">Plus-value bourse{foreign.length > 0 ? ' Casablanca' : ''}</span>
        </span>
        <span className="flex items-center gap-1">
          {action}
          <button type="button" onClick={open} className="flex h-8 w-8 items-center justify-center rounded-full bg-fg/10 transition hover:bg-fg/20" aria-label="Voir le détail de mes actions" title="Voir le détail">
            <CandlestickChart size={16} strokeWidth={1.8} />
          </button>
        </span>
      </div>

      {ready.length ? (
        <>
          <div className={`serif relative mt-4 whitespace-nowrap text-[32px] leading-[0.95] sm:text-[40px] ${up ? 'text-success' : 'text-error'}`}>
            <Amount value={Math.abs(gain)} sign={up ? '+' : '−'} hidden={hidden} animate />
          </div>
          <div className="relative mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[15px] font-bold leading-none ${up ? 'bg-success/15 text-success' : 'bg-error/15 text-error'}`}>
              <ArrowUpRight size={15} strokeWidth={2.5} className={up ? '' : 'rotate-90'} />
              {pct(cost ? gain / cost : 0)}
            </span>
            <span className="inline-flex items-center gap-1.5 text-fg-muted">
              Aujourd'hui <DayChange change={dayPct} amount={day} hidden={hidden} />
            </span>
            <span className="text-fg-muted">
              {hidden ? '••••' : money(value)} pour {hidden ? '••••' : money(cost)} investis
            </span>
          </div>
        </>
      ) : (
        <p className="relative mt-4 text-[13px] text-fg-muted">{bourse.state === 'loading' ? 'Lecture des cours de Casablanca…' : bourse.quotes.length ? 'Indiquez le nombre de titres de vos actions pour calculer la plus-value.' : 'Cours de Casablanca indisponibles pour le moment.'}</p>
      )}

      {foreign.length > 0 && (
        <div className="relative mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-fg/10 pt-3">
          <span className="min-w-0">
            <span className="label block">International stocks</span>
            <span className="block text-[12px] text-fg-muted">{[...new Set(foreign.map((s) => s.quote.name))].join(', ')}</span>
            {abroad.ready.length > 0 && <DayChange change={abroad.dayPct} amount={abroad.day} hidden={hidden} className="mt-1" />}
          </span>
          {abroad.ready.length > 0 && (
            <span className={`serif text-[20px] ${abroad.gain >= 0 ? 'text-success' : 'text-error'}`}>
              <Amount value={Math.abs(abroad.gain)} sign={abroad.gain >= 0 ? '+' : '−'} hidden={hidden} />
              <span className="ml-2 text-[13px] font-semibold">{pct(abroad.cost ? abroad.gain / abroad.cost : 0)}</span>
            </span>
          )}
        </div>
      )}

      {missing.length > 0 && bourse.quotes.length > 0 && (
        <button type="button" onClick={open} className="relative mt-2 inline-flex items-center gap-1.5 self-start text-left text-[12px] font-medium text-warning hover:underline">
          <TriangleAlert size={13} className="shrink-0" /> À compléter : {missing.map((m) => m.name).join(', ')}
        </button>
      )}

      {/* Bandeau : cours de mes actions et variation du jour (doublé pour défiler sans coupure) */}
      {tape.length > 0 && (
        <div className="relative -mx-5 mt-auto overflow-hidden pt-4 sm:-mx-6">
          <div className="bourse-tape flex w-max text-[12px]">
            {[0, 1].map((copy) => (
              <div key={copy} className="flex min-w-[640px] shrink-0 justify-around" aria-hidden={copy === 1}>
                {tape.map((s) => (
                  <span key={s.id} className="inline-flex items-center gap-1.5 whitespace-nowrap px-4">
                    <b>{s.name}</b>
                    <span key={s.price} className="quote-flash num">{price(s.price)}</span>
                    <span className={s.change > 0 ? 'text-success' : s.change < 0 ? 'text-error' : 'text-fg-muted'}>
                      {s.change > 0 ? '▲' : s.change < 0 ? '▼' : '='} {Math.abs(s.change).toFixed(2).replace('.', ',')} %
                    </span>
                  </span>
                ))}
              </div>
            ))}
          </div>
          {bourse.at && <p className="px-5 pt-1.5 text-[11px] text-fg-muted sm:px-6">Cours en MAD lus le {moment(bourse.at)}{bourse.state === 'error' ? ' (hors ligne)' : ''}</p>}
        </div>
      )}
    </div>
  );
}
