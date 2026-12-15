import { useLayoutEffect, useMemo, useState } from 'react';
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
const LEVELS = 3; // rangées de noms de chaque côté de l'axe
const STEP = 34; // écart vertical entre deux rangées (px)
const NEAR = 24; // distance de la première rangée à l'axe (px)
const SPACE = 8; // espace minimal entre deux noms d'une même rangée (px)
const MAX_LABEL = 210;

// Largeur d'un nom à l'écran (police de l'app, 12 px gras), pour placer les noms sans chevauchement
let canvas;
function labelWidth(text) {
  canvas ??= document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `700 12px ${getComputedStyle(document.body).fontFamily}`;
  return Math.min(MAX_LABEL, Math.ceil(ctx.measureText(text).width) + 22);
}

/** Largeur suivie dès que l'élément apparaît (la frise peut naître vide, puis se remplir). */
function useWidth() {
  const [el, setEl] = useState(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!el) return undefined;
    setWidth(el.getBoundingClientRect().width);
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, Math.round(width)];
}

/**
 * Frise horizontale des investissements : un repère par achat, à sa date, avec son nom en couleur
 * qui clignote doucement. Les noms se rangent au-dessus et en dessous de l'axe selon leur largeur
 * réelle, sans se chevaucher. Toucher un nom fait défiler jusqu'à sa ligne dans la liste.
 */
export default function InvestTimeline({ items, hidden }) {
  const [ref, width] = useWidth();

  const layout = useMemo(() => {
    const dated = items.filter((a) => a.date).sort((a, b) => time(a.date) - time(b.date));
    if (!dated.length || !width) return { list: [], years: [], levels: 1 };
    const today = Date.now();
    const lo = time(dated[0].date);
    const hi = Math.max(today, time(dated.at(-1).date));
    const pad = Math.max((hi - lo) * 0.06, 20 * DAY);
    const min = lo - pad;
    const max = hi + pad;
    const pct = (t) => ((t - min) / (max - min)) * 100;

    // Rangées : 0..LEVELS-1 au-dessus, LEVELS..2*LEVELS-1 en dessous ; on note où finit le dernier nom
    const ends = new Array(LEVELS * 2).fill(-Infinity);
    let levels = 1;
    const list = dated.map((a, i) => {
      const x = (pct(time(a.date)) / 100) * width;
      const w = Math.min(labelWidth(a.name), width);
      const left = Math.max(0, Math.min(width - w, x - w / 2));
      const order = [];
      for (let l = 0; l < LEVELS; l++) order.push(...(i % 2 ? [LEVELS + l, l] : [l, LEVELS + l]));
      const row = order.find((r) => left >= ends[r] + SPACE) ?? order.reduce((best, r) => (ends[r] < ends[best] ? r : best), order[0]);
      ends[row] = left + w;
      const level = row % LEVELS;
      levels = Math.max(levels, level + 1);
      return { a, x, left, w, above: row < LEVELS, offset: NEAR + level * STEP, color: investColor(a.name), delay: (i % 6) * 0.25 };
    });
    const years = [];
    for (let y = new Date(min).getFullYear() + 1; y <= new Date(today).getFullYear(); y++) {
      const p = pct(new Date(`${y}-01-01T12:00:00`).getTime());
      if (p > 2 && p < 98) years.push({ y, x: (p / 100) * width });
    }
    return { list, years, today: (pct(today) / 100) * width, levels };
  }, [items, width]);

  const half = NEAR + (layout.levels - 1) * STEP + 18;
  const go = (id) => document.getElementById(`inv-row-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const empty = !items.some((a) => a.date);

  return (
    <section className="glass animate-fade-up overflow-hidden p-4 sm:p-5" aria-label="Frise des investissements">
      <p className="label">Frise des investissements</p>
      {empty ? (
        <p className="py-8 text-center text-[13px] text-fg-muted">Vos investissements apparaîtront ici, chacun à sa date.</p>
      ) : (
        <div ref={ref} className="relative mt-2" style={{ height: half * 2 }}>
          {/* Axe du temps */}
          <div className="absolute inset-x-0 h-[2px] -translate-y-1/2 rounded-full bg-fg/20" style={{ top: half }} />
          {layout.years.map(({ y, x }) => (
            <div key={y} className="absolute -translate-x-1/2" style={{ left: x, top: half }}>
              <span className="block h-3 w-px -translate-y-1/2 bg-fg/35" />
              <span className="absolute left-1/2 top-2 -translate-x-1/2 text-[10px] text-fg-muted">{y}</span>
            </div>
          ))}
          <span
            className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fg/50"
            style={{ left: layout.today, top: half }}
            title="Aujourd'hui"
          />

          {layout.list.map(({ a, x, left, w, above, offset, color, delay }) => (
            <div key={a.id}>
              {/* Tige du repère jusqu'à son nom */}
              <span
                className="absolute w-px -translate-x-1/2"
                style={{ left: x, background: color, opacity: 0.5, top: above ? half - offset + 8 : half, height: offset - 8 }}
              />
              <span
                className="inv-blink absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[rgb(var(--second))]"
                style={{ left: x, top: half, background: color, '--inv-color': color, animationDelay: `${delay}s` }}
              />
              <button
                type="button"
                onClick={() => go(a.id)}
                className="inv-blink absolute -translate-y-1/2 truncate whitespace-nowrap rounded-full px-2.5 py-1 text-left text-[12px] font-bold leading-none"
                style={{
                  left,
                  maxWidth: w,
                  top: above ? half - offset : half + offset,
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
          ))}
        </div>
      )}
    </section>
  );
}
