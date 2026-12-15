import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { pct } from '../utils/format';
import Amount from './ui/Amount';

/**
 * Carte KPI. `trend` = variation relative vs mois précédent ; `goodWhenUp` inverse la couleur (dépenses).
 */
export default function KpiCard({
  label,
  value,
  icon: Icon,
  tone = 'accent',
  trend,
  trendLabel = 'vs mois dernier',
  goodWhenUp = true,
  delay = 0,
  hint,
  hidden = false,
  action = null,
  className = '',
}) {
  const hasTrend = Number.isFinite(trend);
  const good = hasTrend && (trend >= 0) === goodWhenUp;
  return (
    <div className={`glass glass-hover animate-fade-up min-w-0 px-3.5 py-3 sm:px-4 ${className}`} style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center justify-between gap-2">
        <span className="label truncate">{label}</span>
        <span className="flex items-center gap-1">
          {action}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full" style={{ background: `rgb(var(--${tone}) / 0.16)`, color: `rgb(var(--${tone}-ink))` }}>
            <Icon size={13} strokeWidth={1.8} />
          </span>
        </span>
      </div>
      <div className="serif mt-2 truncate text-[18px] leading-none sm:text-[20px] 2xl:text-[24px]">
        <Amount value={value} hidden={hidden} animate />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
        {hasTrend ? (
          <>
            <span
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[13px] font-bold leading-none ${
                good ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
              }`}
            >
              {trend >= 0 ? <ArrowUpRight size={13} strokeWidth={2.5} /> : <ArrowDownRight size={13} strokeWidth={2.5} />}
              {pct(trend)}
            </span>
            <span className="text-fg-muted">{trendLabel}</span>
          </>
        ) : (
          <span className="text-fg-muted">{hint}</span>
        )}
      </div>
    </div>
  );
}
