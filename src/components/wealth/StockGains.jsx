import { useState } from 'react';
import { Pencil, Plus, RefreshCw } from 'lucide-react';
import Amount from '../ui/Amount';
import Card from '../ui/Card';
import DayChange from './DayChange';
import { followed, splitStocks, stockTotals } from '../BourseCard';
import { quoteText } from '../../utils/bourse';
import { useFinance } from '../../context/FinanceContext';
import { useInvestments } from '../../hooks/useInvestments';
import { money, pct } from '../../utils/format';

/** Mes actions : Casablanca d'un côté, International stocks de l'autre, chacune avec sa plus-value totale. */
export default function StockGains(props) {
  const { bourse } = useFinance();
  const { stocks } = useInvestments();
  const { local, foreign } = splitStocks(stocks);
  return (
    <>
      <StockList {...props} title="Mes actions · Bourse de Casablanca" stocks={local} watched={[]} />
      <StockList {...props} title="International stocks" stocks={foreign} watched={followed(stocks, bourse.quotes)} />
    </>
  );
}

/** Une place : prix d'achat, dernier cours et plus-value de chaque action ; `watched` : actions suivies sans titres saisis. */
function StockList({ title, stocks, watched, hidden, onEditTx, onEdit, onAdd }) {
  const { bourse, assets } = useFinance();
  const [reading, setReading] = useState(false);
  const refresh = async () => {
    setReading(true);
    await bourse.reload();
    setReading(false);
  };
  if (!stocks.length && !watched.length) return null;
  const { ready, value, cost, gain, day, dayPct } = stockTotals(stocks);
  const edit = (s) => (s.tx ? onEditTx?.(s.tx) : onEdit?.(assets.find((a) => a.id === s.id)));
  return (
    <Card
      title={title}
      subtitle={bourse.at ? `Cours lus le ${new Date(bourse.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit' })}${bourse.state === 'error' ? ' (hors ligne)' : ''}` : 'Cours indisponibles'}
      action={
        <span className="flex items-center gap-2">
          {ready.length > 0 && (
            <span className={`serif text-[20px] ${gain >= 0 ? 'text-success' : 'text-error'}`}>
              <Amount value={Math.abs(gain)} sign={gain >= 0 ? '+' : '−'} hidden={hidden} />
            </span>
          )}
          <button type="button" onClick={refresh} disabled={reading} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-fg/10 transition hover:bg-fg/20" aria-label="Actualiser les cours" title="Actualiser les cours">
            <RefreshCw size={15} className={reading ? 'animate-spin' : ''} />
          </button>
        </span>
      }
    >
      {ready.length > 0 && (
        <p className="mb-4 text-[13px] text-fg-muted">
          Plus-value <b className={gain >= 0 ? 'text-success' : 'text-error'}>{pct(cost ? gain / cost : 0)}</b> · {hidden ? '••••' : money(value)} pour {hidden ? '••••' : money(cost)} investis
          <span className="mt-1.5 flex items-center gap-1.5">
            Aujourd'hui <DayChange change={dayPct} amount={day} hidden={hidden} />
          </span>
        </p>
      )}
      <ul className="flex flex-col divide-y divide-line">
        {stocks.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{s.name}</span>
              {s.quote && <DayChange key={s.change} change={s.change} amount={s.day} hidden={hidden} className="my-1" />}
              <span className="block text-[12px] text-fg-muted">
                {s.ready ? `${s.quantity} × ${money(s.cost / s.quantity)} → ${quoteText(s.quote)}` : `Investi ${hidden ? '••••' : money(s.cost)}${s.quote ? ` · cours ${quoteText(s.quote)}` : ' · société non reconnue'}`}
              </span>
            </span>
            {s.ready ? (
              <span key={s.price} className="quote-flash shrink-0 text-right">
                <Amount value={s.value} hidden={hidden} className="block text-[14px] font-semibold" />
                <span className={`block text-[12px] font-medium ${s.gain >= 0 ? 'text-success' : 'text-error'}`}>
                  {hidden ? '••' : `${s.gain >= 0 ? '+' : '−'}${money(Math.abs(s.gain))} · ${pct(s.gain / s.cost)}`}
                </span>
              </span>
            ) : null}
            {s.ready ? (
              <button type="button" onClick={() => edit(s)} className="-mr-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-fg-muted transition hover:bg-fg/10 hover:text-fg" aria-label={`Modifier ${s.name}`} title="Modifier">
                <Pencil size={15} />
              </button>
            ) : (
              <button type="button" onClick={() => edit(s)} className="btn-ghost shrink-0 !px-3 text-xs">
                <Pencil size={13} /> {!s.quote ? 'Corriger le nom' : s.quantity > 0 ? 'Vérifier' : 'Nombre de titres'}
              </button>
            )}
          </li>
        ))}
        {watched.map((q) => (
          <li key={q.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{q.name}</span>
              <DayChange key={q.change} change={q.change} className="my-1" />
              <span className="block text-[12px] text-fg-muted">Cours {quoteText(q.quote)} · pas encore de titres saisis</span>
            </span>
            <button type="button" onClick={() => onAdd('stock', q.name)} className="btn-ghost shrink-0 !px-3 text-xs">
              <Plus size={13} /> Mes titres
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
