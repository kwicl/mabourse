import { Pencil } from 'lucide-react';
import Amount from '../ui/Amount';
import Card from '../ui/Card';
import { stockTotals } from '../BourseCard';
import { useFinance } from '../../context/FinanceContext';
import { useInvestments } from '../../hooks/useInvestments';
import { money, pct } from '../../utils/format';

/** Mes actions de Casablanca : prix d'achat, dernier cours et plus-value de chacune. */
export default function StockGains({ hidden, onEditTx, onEdit }) {
  const { bourse, assets } = useFinance();
  const { stocks } = useInvestments();
  if (!stocks.length) return null;
  const { ready, gain } = stockTotals(stocks);
  const edit = (s) => (s.tx ? onEditTx?.(s.tx) : onEdit?.(assets.find((a) => a.id === s.id)));
  return (
    <Card
      title="Bourse de Casablanca"
      subtitle={bourse.at ? `Cours lus le ${new Date(bourse.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}` : 'Cours indisponibles'}
      action={
        ready.length > 0 && (
          <span className={`serif text-[20px] ${gain >= 0 ? 'text-success' : 'text-error'}`}>
            <Amount value={Math.abs(gain)} sign={gain >= 0 ? '+' : '−'} hidden={hidden} />
          </span>
        )
      }
    >
      <ul className="flex flex-col divide-y divide-line">
        {stocks.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-semibold">{s.name}</span>
              <span className="block text-[12px] text-fg-muted">
                {s.ready ? `${s.quantity} × ${money(s.cost / s.quantity)} → ${money(s.price)}` : `Investi ${hidden ? '••••' : money(s.cost)}${s.quote ? ` · cours ${money(s.price)}` : ' · société non reconnue'}`}
              </span>
            </span>
            {s.ready ? (
              <span className="shrink-0 text-right">
                <Amount value={s.value} hidden={hidden} className="block text-[14px] font-semibold" />
                <span className={`block text-[12px] font-medium ${s.gain >= 0 ? 'text-success' : 'text-error'}`}>
                  {hidden ? '••' : `${s.gain >= 0 ? '+' : '−'}${money(Math.abs(s.gain))} · ${pct(s.gain / s.cost)}`}
                </span>
              </span>
            ) : (
              <button type="button" onClick={() => edit(s)} className="btn-ghost shrink-0 !px-3 text-xs">
                <Pencil size={13} /> Nombre de titres
              </button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
