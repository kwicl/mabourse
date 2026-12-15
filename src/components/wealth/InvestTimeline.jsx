import { useMemo } from 'react';
import { valueOf } from '../../utils/wealth';
import { money } from '../../utils/format';

/** Couleur propre à chaque investissement (stable : déduite de son nom). */
const PALETTE = ['#F97316', '#0EA5E9', '#10B981', '#A855F7', '#EAB308', '#EC4899', '#14B8A6', '#6366F1', '#EF4444', '#84CC16'];
export function investColor(name) {
  let h = 0;
  for (const ch of String(name ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

const DAY = 86400000;
const time = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`).getTime();
const ROWS = 4; // 2 rangées au-dessus de l'axe, 2 en dessous
const GAP = 22; // écart minimal (en % de largeur) entre deux noms d'une même rangée

/**
 * Frise horizontale des investissements : un repère par achat, à sa date, avec son nom en couleur
 * qui clignote doucement. Toucher un nom fait défiler jusqu'à sa ligne dans la liste.
 */
export default function InvestTimeline({ items, hidden }) {
  const points = useMemo(() => {
    const dated = items.filter((a) => a.date).sort((a, b) => time(a.date) - time(b.date));
    if (!dated.length) return { list: [], years: [] };
    const today = Date.now();
    const lo = time(dated[0].date);
    const hi = Math.max(today, time(dated.at(-1).date));
    const pad = Math.max((hi - lo) * 0.06, 20 * DAY);
    const min = lo - pad;
    const max = hi + pad;
    const pos = (t) => ((t - min) / (max - min)) * 100;
    const lastInRow = new Array(ROWS).fill(-Infinity);
    const list = dated.map((a, i) => {
      const x = pos(time(a.date));
      // Rangée libre la plus proche de l'axe, en alternant dessus / dessous
      const order = i % 2 ? [2, 0, 3, 1] : [0, 2, 1, 3];
      const row = order.find((r) => x - lastInRow[r] >= GAP) ?? order[0];
      lastInRow[row] = x;
      return { a, x, row, color: investColor(a.name), delay: (i % 6) * 0.25 };
    });
    const years = [];
    for (let y = new Date(min).getFullYear() + 1; y <= new Date(today).getFullYear(); y++) {
      const x = pos(new Date(`${y}-01-01T12:00:00`).getTime());
      if (x > 2 && x < 98) years.push({ y, x });
    }
    return { list, years, today: pos(today) };
  }, [items]);

  if (!points.list.length) return null;

  const go = (id) => document.getElementById(`inv-row-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });

  return (
    <section className="glass animate-fade-up overflow-hidden p-4 sm:p-5" aria-label="Frise des investissements">
      <p className="label">Frise des investissements</p>
      <div className="relative mt-2 h-[188px]">
        {/* Axe du temps */}
        <div className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-fg/20" />
        {points.years.map(({ y, x }) => (
          <div key={y} className="absolute top-1/2 -translate-x-1/2" style={{ left: `${x}%` }}>
            <span className="block h-3 w-px -translate-y-1/2 bg-fg/35" />
            <span className="absolute left-1/2 top-2 -translate-x-1/2 text-[10px] text-fg-muted">{y}</span>
          </div>
        ))}
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${points.today}%` }} title="Aujourd'hui">
          <span className="block h-2 w-2 rounded-full bg-fg/50" />
        </div>

        {points.list.map(({ a, x, row, color, delay }) => {
          const above = row < 2;
          const level = row % 2; // 0 : près de l'axe, 1 : plus loin
          const offset = 22 + level * 38;
          const align = x < 14 ? 'left' : x > 86 ? 'right' : 'center';
          const shift = align === 'left' ? '-14px' : align === 'right' ? 'calc(-100% + 14px)' : '-50%';
          return (
            <div key={a.id} className="absolute top-1/2" style={{ left: `${x}%` }}>
              {/* Tige du repère vers son nom */}
              <span
                className="absolute left-0 w-px -translate-x-1/2"
                style={{ background: color, opacity: 0.5, height: offset - 8, top: above ? -(offset - 8) : 0 }}
              />
              <span
                className="inv-blink absolute left-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[rgb(var(--second))]"
                style={{ background: color, '--inv-color': color, animationDelay: `${delay}s` }}
              />
              <button
                type="button"
                onClick={() => go(a.id)}
                className="inv-blink absolute max-w-[42vw] truncate whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-bold leading-none sm:max-w-[220px]"
                style={{
                  top: above ? -offset : offset,
                  transform: `translate(${shift}, -50%)`,
                  color,
                  background: `${color}24`,
                  boxShadow: `inset 0 0 0 1px ${color}80`,
                  '--inv-color': color,
                  animationDelay: `${delay}s`,
                }}
                title={`${a.name} · ${hidden ? '••••' : money(valueOf(a))}`}
              >
                {a.name}
              </button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
