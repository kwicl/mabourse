import { useState } from 'react';
import { useChartTheme } from '../../hooks/useChartTheme';
import Amount from '../ui/Amount';
import { money } from '../../utils/format';
import { categoryPhoto } from '../../utils/categoryVisual';

const W = 420;
const H = 360;
const CX = W / 2;
const CY = H / 2 + 4;
const R = 92;
const GAP = 9; // éclatement : chaque part est écartée du centre
const LX = 152; // ellipse des étiquettes (rayons horizontal / vertical)
const LY = 114;
const LINE_END = 108; // fin du trait, avant l'étiquette
const MIN_A = 0.6; // écart angulaire minimal entre deux étiquettes (radians)

const polar = (a, r, ox = CX, oy = CY) => [ox + r * Math.sin(a), oy - r * Math.cos(a)];

function slicePath(a0, a1, r, ox, oy) {
  const [x0, y0] = polar(a0, r, ox, oy);
  const [x1, y1] = polar(a1, r, ox, oy);
  const large = a1 - a0 > Math.PI ? 1 : 0;
  if (a1 - a0 >= Math.PI * 2 - 1e-6) {
    return `M ${ox} ${oy - r} A ${r} ${r} 0 1 1 ${ox - 0.01} ${oy - r} Z`;
  }
  return `M ${ox} ${oy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z`;
}

/**
 * Écarte les angles des étiquettes trop proches, tout autour du cercle (y compris entre la
 * dernière et la première) : chaque paire trop serrée est écartée de part et d'autre.
 */
function spreadAngles(parts) {
  const n = parts.length;
  if (n < 2) return;
  const TAU = Math.PI * 2;
  const min = Math.min(MIN_A, TAU / n);
  for (let k = 0; k < 200; k++) {
    let moved = false;
    for (let i = 0; i < n; i++) {
      const a = parts[i];
      const b = parts[(i + 1) % n];
      const gap = (b.la - a.la + (i === n - 1 ? TAU : 0));
      if (gap < min - 1e-4) {
        const d = (min - gap) / 2;
        a.la -= d;
        b.la += d;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/**
 * Parts éclatées façon « infographie » : chaque catégorie est une part écartée du centre,
 * reliée par un trait fin à son pourcentage (grand, fin) et à son nom et montant (petits).
 */
export default function ExplodedPie({ data, limit = 8 }) {
  const t = useChartTheme();
  const [active, setActive] = useState(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="py-12 text-center text-sm text-fg-muted">Aucune dépense sur cette période.</p>;

  const top = data.slice(0, limit).map((d, i) => ({ ...d, color: d.color || t.ramp[i % t.ramp.length], photo: categoryPhoto(d) }));
  const rest = data.slice(limit).reduce((s, d) => s + d.value, 0);
  const slices = rest > 0 ? [...top, { id: 'other', name: 'Autres', value: rest, color: t.other }] : top;

  let a = 0;
  const parts = slices.map((s, i) => {
    const span = (s.value / total) * Math.PI * 2;
    const a0 = a;
    a += span;
    const mid = a0 + span / 2;
    const [ox, oy] = polar(mid, slices.length > 1 ? GAP : 0);
    const [px, py] = polar(mid, R * 0.62, ox, oy);
    return { ...s, i, a0, a1: a, ox, oy, x: px, y: py, la: mid, share: s.value / total };
  });
  spreadAngles(parts);
  for (const p of parts) {
    p.lx = CX + LX * Math.sin(p.la);
    p.ly = CY - LY * Math.cos(p.la);
    [p.ex, p.ey] = polar(p.la, LINE_END);
    // Bloc de texte tourné vers l'extérieur : au-dessus en haut, en dessous en bas, centré sur les côtés
    p.ty = p.ly - Math.cos(p.la) * 24 - 8;
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label="Répartition des dépenses par catégorie">
      <defs>
        {parts.map((p) => (
          <radialGradient key={p.id} id={`xp-${p.id}`} cx={CX} cy={CY} r={R + GAP} gradientUnits="userSpaceOnUse">
            <stop offset="0.15" stopColor={p.color} stopOpacity="0.72" />
            <stop offset="1" stopColor={p.color} />
          </radialGradient>
        ))}
        {parts.map((p) => (
          <clipPath key={p.id} id={`xp-clip-${p.id}`}>
            <path d={slicePath(p.a0, p.a1, R, p.ox, p.oy)} />
          </clipPath>
        ))}
        <filter id="xp-gray">
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <filter id="xp-shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor={t.dark ? '#000' : '#5a3a2a'} floodOpacity={t.dark ? 0.45 : 0.22} />
        </filter>
      </defs>

      {parts.map((p) => {
        const dim = active != null && active !== p.i;
        return (
          <g
            key={p.id}
            onMouseEnter={() => setActive(p.i)}
            onMouseLeave={() => setActive(null)}
            style={{ opacity: dim ? 0.45 : 1, transition: 'opacity .25s ease-out' }}
          >
            {/* Photo en gris derrière la part, teintée par la couleur de la catégorie */}
            {p.photo && (
              <image
                href={p.photo}
                x={p.ox - R}
                y={p.oy - R}
                width={R * 2}
                height={R * 2}
                preserveAspectRatio="xMidYMid slice"
                clipPath={`url(#xp-clip-${p.id})`}
                filter="url(#xp-gray)"
                className="xp-slice"
                style={{ transformOrigin: `${CX}px ${CY}px`, animationDelay: `${p.i * 70}ms` }}
              />
            )}
            <path
              d={slicePath(p.a0, p.a1, R, p.ox, p.oy)}
              fill={`url(#xp-${p.id})`}
              fillOpacity={p.photo ? 0.3 : 1}
              filter="url(#xp-shadow)"
              className="xp-slice"
              style={{ transformOrigin: `${CX}px ${CY}px`, animationDelay: `${p.i * 70}ms` }}
            >
              <title>{`${p.name} : ${money(p.value)} (${Math.round(p.share * 100)} %)`}</title>
            </path>
            <g className="xp-label" style={{ animationDelay: `${350 + p.i * 70}ms` }}>
            {/* Trait fin de la part vers son étiquette */}
            <line
              x1={p.x}
              y1={p.y}
              x2={p.ex}
              y2={p.ey}
              stroke={t.ink}
              strokeOpacity="0.55"
              strokeWidth="0.8"
            />
            <circle cx={p.x} cy={p.y} r="1.8" fill={t.ink} fillOpacity="0.7" />
            <g transform={`translate(${p.lx} ${p.ty})`} textAnchor="middle">
              <text y="0" fontSize="21" fontWeight="300" fill={t.ink} style={{ letterSpacing: '-0.03em' }}>
                {Math.round(p.share * 100)}%
              </text>
              <text y="13" fontSize="9.5" fill={t.ink} fillOpacity="0.85">
                {p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name}
              </text>
              <text y="24" fontSize="9" fill={t.axis} className="num">
                {money(p.value)}
              </text>
            </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

/** Liste de toutes les catégories : montant, poids et barre proportionnelle. */
export function CategoryWeights({ data }) {
  const t = useChartTheme();
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return null;
  const max = data[0]?.value || 1;
  return (
    <ul className="flex flex-col gap-2.5">
      {data.map((d, i) => {
        const color = d.color || t.ramp[i % t.ramp.length];
        const share = d.value / total;
        return (
          <li key={d.id} className="grid grid-cols-[minmax(0,1fr)_auto_3.2rem] items-center gap-x-3 gap-y-1 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
              <span className="truncate">{d.name}</span>
            </span>
            <Amount value={d.value} className="num text-right" />
            <span className="num text-right text-fg-muted">{(share * 100).toFixed(1)} %</span>
            <span className="col-span-3 h-1 overflow-hidden rounded-full bg-fg/10">
              <span className="grow-x block h-full rounded-full" style={{ width: `${(d.value / max) * 100}%`, background: color }} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
