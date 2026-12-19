import Segmented from './ui/Segmented';
import PeriodTimeline from './PeriodTimeline';
import { useFinance } from '../context/FinanceContext';
import { usePeriod } from '../hooks/usePeriod';
import { PERIODS, rangeLabel } from '../utils/periods';

const PRESETS = PERIODS.filter((p) => p.key !== 'custom').map((p) => ({ value: p.key, label: p.label, soft: p.key === 'today' }));

/**
 * Sélecteur de période global (accueil, opérations…) : préréglages, plage Du / Au et frise animée.
 * La période est partagée : la changer ici la change partout (usePeriod).
 */
export default function PeriodPicker({ className = '', compact = false }) {
  const { transactions } = useFinance();
  const { periodKey, period, range: r, choosePeriod, chooseRange } = usePeriod(transactions);
  const days = Math.round((new Date(`${r.to}T12:00:00`) - new Date(`${r.from}T12:00:00`)) / 86400000) + 1;

  // Saisie Du / Au : bascule en période personnalisée
  const chooseDate = (field, value) => {
    if (!value) return;
    const next = { from: r.from, to: r.to, [field]: value };
    chooseRange(next.from, next.to);
  };

  return (
    <section className={`glass animate-fade-up p-4 sm:p-5 ${className}`} aria-label="Période">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
          <Segmented value={periodKey} onChange={choosePeriod} options={PRESETS} />
        </div>
        <div
          className={`grid grid-cols-1 gap-1 rounded-2xl border p-2 transition-all duration-300 ease-out min-[420px]:grid-cols-2 sm:flex sm:items-center sm:gap-2 sm:rounded-full sm:p-1 sm:pl-4 ${
            periodKey === 'custom' ? 'border-accent bg-fg/10 shadow-soft' : 'border-line bg-fg/5'
          }`}
        >
          <label className="flex min-w-0 items-center gap-2 pl-2 sm:pl-0">
            <span className="label shrink-0">Du</span>
            <input
              type="date"
              value={r.from}
              max={r.to}
              onChange={(e) => chooseDate('from', e.target.value)}
              className="w-full min-w-0 rounded-full bg-transparent px-2 py-1.5 text-sm outline-none focus:bg-fg/10 sm:w-auto"
              aria-label="Date de début"
            />
          </label>
          <label className="flex min-w-0 items-center gap-2 pl-2 sm:pl-0">
            <span className="label shrink-0">Au</span>
            <input
              type="date"
              value={r.to}
              min={r.from}
              onChange={(e) => chooseDate('to', e.target.value)}
              className="w-full min-w-0 rounded-full bg-transparent px-2 py-1.5 text-sm outline-none focus:bg-fg/10 sm:w-auto"
              aria-label="Date de fin"
            />
          </label>
        </div>
      </div>

      <p key={`${r.from}-${r.to}`} className="tl-swap mt-4 text-sm text-fg-muted" aria-live="polite">
        <strong className="font-semibold text-fg">{rangeLabel(r.from, r.to)}</strong>
        {' · '}
        {days} {days > 1 ? 'jours' : 'jour'}
        {period.vs ? ` · ${period.vs}` : ''}
      </p>
      <PeriodTimeline from={r.from} to={r.to} transactions={transactions} onChange={chooseRange} />
      {!compact && <p className="mt-2 text-xs text-fg-muted">Tirez une poignée pour changer une borne, ou faites glisser la fenêtre éclairée pour la déplacer.</p>}
    </section>
  );
}
