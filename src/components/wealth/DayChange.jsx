import { money } from '../../utils/format';

/** Variation du jour, à la hausse ou à la baisse : « ▲ 2,26 % » et, si `amount` est donné, son effet en MAD. */
export default function DayChange({ change, amount, hidden, className = '' }) {
  const way = Math.abs(change) < 0.005 ? 0 : Math.sign(change);
  return (
    <span className={`num inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${way > 0 ? 'bg-success/15 text-success' : way < 0 ? 'bg-error/15 text-error' : 'bg-fg/10 text-fg-muted'} ${className}`}>
      {way > 0 ? '▲' : way < 0 ? '▼' : '='} {Math.abs(change).toFixed(2).replace('.', ',')} %
      {amount != null && way !== 0 && <span className="font-medium">· {hidden ? '••' : `${way > 0 ? '+' : '−'}${money(Math.abs(amount))}`}</span>}
    </span>
  );
}
