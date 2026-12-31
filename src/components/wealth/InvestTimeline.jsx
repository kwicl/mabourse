import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Building2, CircleDollarSign, Coins, LandPlot } from 'lucide-react';
import { investedOf, isValued, valueOf } from '../../utils/wealth';
import { NATURES } from '../../utils/investments';
import { money } from '../../utils/format';
import InView from '../ui/InView';
import { useChartTheme } from '../../hooks/useChartTheme';
import { ensure } from '../../theme/themes';

const TOP = 3; // investissements animés (les plus gros montants)
const PER_ROW = 5; // points par rangée
const MAX_DOTS = 50; // environ, pour la plus grosse colonne : fixe la valeur d'un point
const LEVEL = 34; // écart entre deux lignes de type (px)
const HEAD = 22; // marge au-dessus de la première ligne (px)
const BOX = 16; // hauteur du cartouche de date (px), quand la date est écrite à plat

const LEVELS = {
  terrain: { label: 'Terrain', Icon: LandPlot },
  immeuble: { label: 'Immeuble', Icon: Building2 },
  actions: { label: 'Actions', Icon: CircleDollarSign },
  or: { label: 'Or', Icon: Coins },
};

const dateOf = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
const plain = (v) => Math.round(v).toLocaleString('fr-FR');
const kindOf = (a) => a.nature; // voir useInvestments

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

/** Valeur d'un point : 1, 2 ou 5 × 10ⁿ, pour que la plus grosse colonne tienne en MAX_DOTS points environ. */
function dotUnit(max) {
  const raw = Math.max(1, max / MAX_DOTS);
  const base = 10 ** Math.floor(Math.log10(raw));
  return base * [1, 2, 5, 10].find((m) => m * base >= raw);
}

/** Points d'une colonne, type par type : tranches pleines, puis un cercle vide pour la tranche entamée. */
function dotsOf(column, levels, unit) {
  return levels.flatMap((id) => {
    const total = column.items.filter((a) => kindOf(a) === id).reduce((s, a) => s + investedOf(a), 0);
    const full = Math.floor(total / unit);
    return Array.from({ length: Math.ceil(total / unit) }, (_, n) => ({ id, full: n < full }));
  });
}

/** Colonnes de temps : par mois, sinon par trimestre, sinon par année si la place manque. */
const GROUPS = [
  { key: (d) => `${d.getFullYear()}-${String(d.getMonth()).padStart(2, '0')}`, label: (d) => `${d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')} ${String(d.getFullYear()).slice(2)}` },
  { key: (d) => `${d.getFullYear()}-${Math.floor(d.getMonth() / 3)}`, label: (d) => `T${Math.floor(d.getMonth() / 3) + 1} ${String(d.getFullYear()).slice(2)}` },
  { key: (d) => `${d.getFullYear()}`, label: (d) => `${d.getFullYear()}` },
];

function columnsOf(list, room) {
  for (const { key, label } of GROUPS) {
    const map = new Map();
    for (const a of list) {
      const d = dateOf(a.date);
      const k = key(d);
      if (!map.has(k)) map.set(k, { key: k, label: label(d), items: [] });
      map.get(k).items.push(a);
    }
    if (map.size > room && key !== GROUPS.at(-1).key) continue;
    // Mois sans saisie : montrés eux aussi s'il y a la place
    if (key === GROUPS[0].key) {
      const all = new Map();
      const end = dateOf(list.at(-1).date);
      for (const d = dateOf(list[0].date); all.size <= room; d.setMonth(d.getMonth() + 1, 1)) {
        const k = key(d);
        all.set(k, map.get(k) ?? { key: k, label: label(d), items: [] });
        if (k === key(end)) return [...all.values()];
      }
    }
    return [...map.values()].slice(-room);
  }
  return [];
}

/** Détails des saisies d'une colonne : au survol, ou épinglés d'un clic (les lignes deviennent alors des boutons). */
function Details({ column, tint, hidden, pinned, onSelect, style }) {
  const mask = (v) => (hidden ? '••••' : money(v));
  return (
    <div className={`wtl-tip absolute z-20 rounded-xl border border-line p-2 text-xs shadow-lift ${pinned ? '' : 'pointer-events-none'}`} style={style} role="status">
      {column.items.map((a) => {
        const { label, Icon } = LEVELS[kindOf(a)];
        const gain = isValued(a) && investedOf(a) ? valueOf(a) / investedOf(a) - 1 : null;
        return (
          <button key={a.id} type="button" tabIndex={pinned ? 0 : -1} onClick={() => onSelect?.(a.id)} className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1.5 text-left transition hover:bg-fg/10">
            <Icon size={14} className="mt-px shrink-0" style={{ color: tint(kindOf(a)) }} />
            <span className="min-w-0 flex-1">
              <span className="block break-words font-semibold leading-tight">{a.name}</span>
              <span className="block text-fg-muted">
                {dateOf(a.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })} · {label}
              </span>
              <span className="block">
                Investi <b>{mask(investedOf(a))}</b>
              </span>
              {gain !== null && (
                <span className="block">
                  Valeur <b>{mask(valueOf(a))}</b>
                  {!hidden && <span className={gain < 0 ? 'text-error' : 'text-success'}> {`${gain < 0 ? '−' : '+'}${Math.abs(gain * 100).toFixed(1).replace('.', ',')} %`}</span>}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Frise du patrimoine, façon infographie : un cartouche par mois ; au-dessus, une tige par saisie qui monte
 * jusqu'à la ligne de son type de bien, dans la couleur de ce type ; en dessous, le montant investi et ses points (un point = une
 * tranche fixe, un cercle vide = une tranche entamée). Le reste se lit au survol ou au toucher.
 * Les plus gros investissements ont une tige épaisse, une onde sur leur repère et des points qui ondulent.
 */
export default function InvestTimeline({ items, hidden, onSelect }) {
  const [ref, width] = useWidth();
  const box = useRef(null);
  const [hover, setHover] = useState(null);
  const [pinned, setPinned] = useState(null);
  // Couleurs du thème : cartouches dans l'accent, une teinte par type d'investissement
  const { surface, accent: ink, types } = useChartTheme();
  const text = ensure(ink, surface, 4.5);
  const onInk = ensure(surface, ink, 4.5);
  const tint = (id) => types[id];
  const small = width < 560;
  const gutter = small ? 24 : 96;

  const { columns, levels, top, unit } = useMemo(() => {
    const list = items.filter((a) => a.date).sort((a, b) => dateOf(a.date) - dateOf(b.date));
    if (!list.length || !width) return { columns: [], levels: [], top: new Map(), unit: 1 };
    const cols = columnsOf(list, Math.max(2, Math.floor((width - gutter) / (small ? 24 : 34)))).map((c) => ({ ...c, total: c.items.reduce((s, a) => s + investedOf(a), 0) }));
    const sums = new Map();
    for (const a of list) sums.set(kindOf(a), (sums.get(kindOf(a)) ?? 0) + investedOf(a));
    return {
      columns: cols,
      // Le type où l'on a le plus investi est tout en haut
      levels: NATURES.map((n) => n.id).filter((id) => sums.has(id)).sort((a, b) => sums.get(b) - sums.get(a)),
      top: new Map([...list].sort((a, b) => investedOf(b) - investedOf(a)).slice(0, TOP).map((a, i) => [a.id, i])),
      unit: dotUnit(Math.max(...cols.map((c) => c.total))),
    };
  }, [items, width, gutter, small]);

  // Détails épinglés : un clic ailleurs ou Échap les ferme
  useEffect(() => {
    if (pinned === null) return undefined;
    const away = (e) => (e.key === 'Escape' || (e.type === 'pointerdown' && !box.current?.contains(e.target))) && setPinned(null);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [pinned]);

  const empty = !items.some((a) => a.date);
  const col = columns.length ? (width - gutter) / columns.length : 0;
  const pitch = Math.min(10, (col - 2) / PER_ROW);
  const boxTop = HEAD + levels.length * LEVEL;
  // Dates et montants : à plat s'ils tiennent tous dans leur colonne, sinon tous à la verticale
  const dateSize = small ? 7 : 8.5;
  const sumSize = small ? 9 : 11.5;
  const sumOf = (c) => (hidden ? '••••' : plain(c.total));
  const dateLength = Math.max(0, ...columns.map((c) => c.label.length)) * dateSize * 0.68;
  const sumLength = Math.max(0, ...columns.filter((c) => c.items.length).map((c) => sumOf(c).length)) * sumSize * 0.56;
  const boxWidth = Math.min(col - 3, 58);
  const uprightDates = dateLength > boxWidth - 3;
  const uprightSums = sumLength > col - 1;
  const boxHeight = uprightDates ? Math.ceil(dateLength) + 8 : BOX;
  const sumHeight = uprightSums ? Math.ceil(sumLength) + 4 : 14;
  const dotsTop = boxTop + boxHeight + sumHeight + 12;
  const dotRows = hidden ? 0 : Math.max(0, ...columns.map((c) => Math.ceil(dotsOf(c, levels, unit).length / PER_ROW)));
  const height = dotsTop + dotRows * pitch + 4;
  const active = pinned ?? hover;
  const shown = columns.find((c) => c.key === active && c.items.length);
  const at = columns.indexOf(shown);
  const tipWidth = Math.min(250, width);
  const center = gutter + (at + 0.5) * col;
  // À côté de la colonne s'il y a la place, sinon par-dessus, sans sortir de la carte
  const tipLeft = center + col / 2 + tipWidth <= width ? center + col / 2 : center - col / 2 - tipWidth >= 0 ? center - col / 2 - tipWidth : Math.max(0, Math.min(width - tipWidth, center - tipWidth / 2));

  return (
    <InView as="section" className="glass animate-fade-up relative z-10 p-4 sm:p-5" aria-label="Frise du patrimoine">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="label">Frise du patrimoine</p>
        {!empty && !hidden && (
          <p className="flex items-center gap-1.5 text-[11px] text-fg-muted">
            <span className="h-2 w-2 rounded-full bg-fg/60" /> {money(unit).replace(/,0(?=\D*$)/, '')}
            <span className="ml-2 h-2 w-2 rounded-full border border-fg/60" /> moins
          </p>
        )}
      </div>
      {empty ? (
        <p className="py-8 text-center text-[13px] text-fg-muted">Vos investissements apparaîtront ici, chacun à sa date.</p>
      ) : (
        <div ref={ref}>
          <div ref={box} className="relative mt-2" style={{ height }} onPointerLeave={() => setHover(null)}>
            {columns.length > 0 && (
              <svg width={width} height={height} className="absolute inset-0 overflow-visible" aria-hidden="true">
                {/* Une ligne par type de bien */}
                {levels.map((id, i) => {
                  const y = HEAD + i * LEVEL;
                  const { label, Icon } = LEVELS[id];
                  return (
                    <g key={id}>
                      <line x1={gutter} x2={width} y1={y} y2={y} stroke={tint(id)} strokeOpacity={0.45} className="wtl-axis" />
                      <Icon x={0} y={y - 7} width={14} height={14} color={tint(id)} />
                      {!small && <text x={20} y={y} dominantBaseline="central" fontSize={10.5} fontWeight={700} letterSpacing="0.08em" fill="currentColor">{label.toUpperCase()}</text>}
                    </g>
                  );
                })}
                {columns.map((c, i) => {
                  const cx = gutter + (i + 0.5) * col;
                  const delay = 0.15 + (i / columns.length) * 0.9;
                  const lit = active === c.key;
                  const major = c.items.some((a) => top.has(a.id));
                  const gap = Math.min(11, (col - 10) / Math.max(1, c.items.length - 1));
                  const w = uprightDates ? Math.min(boxWidth, 20) : boxWidth;
                  const dateY = boxTop + boxHeight / 2 + 0.5;
                  const sumY = boxTop + boxHeight + 5 + sumHeight / 2;
                  const dots = hidden ? [] : dotsOf(c, levels, unit);
                  const left = cx - ((Math.min(dots.length, PER_ROW) - 1) * pitch) / 2;
                  return (
                    <g key={c.key} opacity={active !== null && shown && !lit ? 0.35 : 1} className="wtl-fade">
                      {c.items.map((a, j) => {
                        const x = cx + (j - (c.items.length - 1) / 2) * gap;
                        const y = HEAD + levels.indexOf(kindOf(a)) * LEVEL;
                        const rank = top.get(a.id);
                        const big = rank !== undefined;
                        const color = tint(kindOf(a));
                        return (
                          <g key={a.id}>
                            <line x1={x} x2={x} y1={boxTop} y2={y + (big ? 5 : 3.5)} stroke={color} strokeWidth={big ? 3 : 1.5} className="wtl-stem" style={{ animationDelay: `${delay + j * 0.08}s` }} />
                            {big && <circle cx={x} cy={y} r={5} fill="none" stroke={color} strokeWidth={1.5} className="wtl-wave" style={{ animationDelay: `${delay + 0.6 + rank * 0.5}s` }} />}
                            <circle cx={x} cy={y} r={big ? 5 : 3.5} fill={big ? color : surface} stroke={color} strokeWidth={1.5} className="wtl-dot" style={{ animationDelay: `${delay + 0.35 + j * 0.08}s` }} />
                          </g>
                        );
                      })}
                      <rect x={cx - w / 2} y={boxTop} width={w} height={boxHeight} rx={2.5} fill={ink} fillOpacity={c.items.length ? 1 : 0.3} />
                      <text x={cx} y={dateY} transform={uprightDates ? `rotate(-90 ${cx} ${dateY})` : undefined} textAnchor="middle" dominantBaseline="central" fontSize={dateSize} fontWeight={700} letterSpacing="0.04em" fill={c.items.length ? onInk : 'currentColor'} fillOpacity={c.items.length ? 1 : 0.6}>
                        {c.label.toUpperCase()}
                      </text>
                      {c.items.length > 0 && (
                        <text x={cx} y={sumY} transform={uprightSums ? `rotate(-90 ${cx} ${sumY})` : undefined} textAnchor="middle" dominantBaseline="central" fontSize={sumSize} fontWeight={major ? 800 : 600} fill={major ? text : 'currentColor'}>
                          {sumOf(c)}
                        </text>
                      )}
                      {dots.map((dot, n) => {
                        const row = Math.floor(n / PER_ROW);
                        const r = pitch * 0.36;
                        return (
                          <g key={n} className="wtl-dot" style={{ animationDelay: `${delay + 0.4 + n * 0.018}s` }}>
                            <circle
                              cx={left + (n % PER_ROW) * pitch}
                              cy={dotsTop + (row + 0.5) * pitch}
                              r={dot.full ? r : r - 0.5}
                              fill={dot.full ? tint(dot.id) : 'none'}
                              stroke={tint(dot.id)}
                              strokeWidth={dot.full ? 0 : 1.2}
                              className={major ? 'wtl-ripple' : undefined}
                              style={{ animationDelay: `${2 + (row + (n % PER_ROW)) * 0.12}s` }}
                            />
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </svg>
            )}
            {/* Zones de survol : toute la colonne */}
            {columns.map((c, i) =>
              c.items.length ? (
                <button
                  key={c.key}
                  type="button"
                  className="absolute inset-y-0 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  style={{ left: gutter + i * col, width: col }}
                  aria-label={`${c.label} : ${hidden ? 'montant masqué' : money(c.total)}, ${c.items.length} saisie${c.items.length > 1 ? 's' : ''}`}
                  aria-expanded={pinned === c.key}
                  onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(c.key)}
                  onFocus={() => setHover(c.key)}
                  onBlur={() => setHover(null)}
                  onClick={() => {
                    setHover(null);
                    setPinned((p) => (p === c.key ? null : c.key));
                  }}
                />
              ) : null,
            )}
            {shown && <Details column={shown} tint={tint} hidden={hidden} pinned={pinned !== null} onSelect={onSelect} style={{ left: tipLeft, width: tipWidth, top: 0, background: surface }} />}
          </div>
          {small && (
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-fg-muted">
              {levels.map((id) => {
                const { label, Icon } = LEVELS[id];
                return (
                  <span key={id} className="inline-flex items-center gap-1.5">
                    <Icon size={12} style={{ color: tint(id) }} /> {label}
                  </span>
                );
              })}
            </p>
          )}
        </div>
      )}
    </InView>
  );
}
