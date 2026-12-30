import { useLayoutEffect, useRef, useState } from 'react';
import { CartesianGrid, ComposedChart, Customized, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import ChartTooltip from './ChartTooltip';
import { niceTicks, seriesColors } from './BalanceChart';
import { useChartTheme } from '../../hooks/useChartTheme';
import { compact, dayLabel } from '../../utils/format';

/**
 * Dépenses de chaque jour (sans cumul) en courbe lissée dont l'épaisseur suit la dépense du jour.
 * Montant arrondi (sans virgule) écrit au-dessus de chaque jour dépensé : à l'horizontale si la place
 * le permet, sinon à la verticale. Si même la verticale est trop serrée (longue période), les plus gros montants
 * passent d'abord ; les autres se lisent au survol. Le graphique tient toujours dans la carte.
 * `data` : [{ date, expense }].
 * `highlight` : { name, color } d'une catégorie, dont le montant du jour est dans `data[].cat`. Sa ligne
 * passe devant et porte seule les chiffres ; la courbe totale reste derrière, estompée.
 */
const MIN_W = 2;
const MAX_W = 14;
const MIN_GAP = 7.2; // écart minimal, en px, entre deux chiffres verticaux
const SIDES = 58; // axe des montants (44) + marge droite (14)
const STEPS = 10; // échantillons par segment pour lisser le ruban

const widthFor = (v, max) => (max > 0 ? MIN_W + (Math.max(0, v) / max) * (MAX_W - MIN_W) : MIN_W);
const amount = (v) => Math.round(v).toLocaleString('fr-FR');

/** Ruban à épaisseur variable le long d'une spline de Catmull-Rom passant par les points. */
function Ribbon({ formattedGraphicalItems, offset, color, max, faded }) {
  const pts = formattedGraphicalItems?.[0]?.props?.points?.filter((p) => p.y != null) ?? [];
  if (pts.length < 2) return null;
  const bottom = offset.top + offset.height;
  const widths = pts.map((p) => widthFor(p.value, max));
  const upper = [];
  const lower = [];

  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s <= STEPS; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / STEPS;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const yRaw = 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      const y = Math.min(bottom, yRaw); // pas de dépense négative sous l'axe
      // Tangente (dérivée de la spline) -> normale
      const dx = 0.5 * ((-p0.x + p2.x) + 2 * (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t + 3 * (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t2);
      const dy = 0.5 * ((-p0.y + p2.y) + 2 * (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t + 3 * (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t2);
      const len = Math.hypot(dx, dy) || 1;
      const half = (widths[i] + (widths[i + 1] - widths[i]) * t) / 2;
      const nx = (-dy / len) * half;
      const ny = (dx / len) * half;
      upper.push(`${(x + nx).toFixed(2)},${(y + ny).toFixed(2)}`);
      lower.push(`${(x - nx).toFixed(2)},${(y - ny).toFixed(2)}`);
    }
  }
  const d = `M${upper.join('L')}L${lower.reverse().join('L')}Z`;
  return <path d={d} fill={color} fillOpacity={0.9} stroke={color} strokeWidth={0.6} strokeLinejoin="round" className={faded ? 'ribbon-dim' : 'ribbon-lit'} opacity={faded ? 0.28 : 1} />;
}

export default function DailyChart({ data, height = 280, highlight = null }) {
  const t = useChartTheme();
  const { expense: color, balance: ink } = seriesColors(t);
  const max = Math.max(0, ...data.map((d) => d.expense ?? 0));
  // Marge haute : place pour la demi-épaisseur et l'étiquette du point le plus haut
  const { domain, ticks } = niceTicks(0, max * 1.15, true);
  // Série qui porte les chiffres : la catégorie choisie, sinon le total
  const labelKey = highlight ? 'cat' : 'expense';

  // Largeur disponible -> écart entre deux jours -> sens des chiffres
  const box = useRef(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const measure = () => setRoom(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const gaps = Math.max(1, data.length - 1);
  const step = (room - SIDES) / gaps;
  const longest = Math.max(0, ...data.map((d) => (d[labelKey] ? amount(d[labelKey]).length : 0)));
  // Plus petit écart (en jours) entre deux jours chiffrés : des jours espacés laissent de la place
  const marked = data.flatMap((d, i) => (d[labelKey] ? [i] : []));
  const apart = Math.min(data.length, ...marked.slice(1).map((i, k) => i - marked[k]));
  const vertical = step * apart < longest * 6.5 + 6;
  const tight = vertical && step * apart < 11; // très serré : chiffres plus petits
  // Jours chiffrés : tous s'ils tiennent, sinon les plus gros montants d'abord
  const shown = new Set();
  if (!vertical || step * apart >= MIN_GAP) marked.forEach((i) => shown.add(i));
  else {
    const reach = Math.ceil(MIN_GAP / Math.max(step, 0.1));
    const free = (i) => {
      for (let k = i - reach + 1; k < i + reach; k++) if (shown.has(k)) return false;
      return true;
    };
    [...marked].sort((a, b) => data[b][labelKey] - data[a][labelKey]).forEach((i) => free(i) && shown.add(i));
  }

  const label = ({ x, y, value, index }) => {
    if (!value || !shown.has(index) || x == null || y == null) return null;
    const ly = y - (highlight ? 4 : widthFor(value, max) / 2) - 5;
    return (
      <text
        x={x}
        y={ly}
        textAnchor={vertical ? 'start' : 'middle'}
        dominantBaseline={vertical ? 'central' : undefined}
        transform={vertical ? `rotate(-90 ${x} ${ly})` : undefined}
        fontSize={tight ? 8 : highlight && !vertical ? 11 : 10}
        fontWeight={highlight ? 600 : undefined}
        fill={ink}
        // Halo couleur de fond : reste lisible quand l'étiquette croise la courbe
        stroke={t.surface}
        strokeWidth={3}
        paintOrder="stroke"
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {amount(value)}
      </text>
    );
  };

  return (
    <div ref={box}>
      <ResponsiveContainer width="100%" height={height}>
        <ComposedChart data={data} margin={{ top: vertical ? 46 : 18, right: 14, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
          <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={32} dy={8} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={domain} ticks={ticks} tickFormatter={compact} width={44} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<ChartTooltip labelFormatter={dayLabel} />} cursor={{ stroke: t.cursor, strokeDasharray: '4 4' }} />
          <Customized component={(props) => <Ribbon {...props} color={color} max={max} faded={Boolean(highlight)} />} />
          {/* Ligne invisible : fournit les points, le survol et les étiquettes */}
          <Line
            type="monotone"
            dataKey="expense"
            name={highlight ? 'Total' : 'Dépenses'}
            stroke={color}
            strokeOpacity={0}
            dot={false}
            activeDot={{ r: 4.5, strokeWidth: 3, stroke: t.surface, fill: color }}
            label={highlight ? false : label}
            isAnimationActive={false}
          />
          {highlight && (
            <Line
              // key : chaque catégorie choisie se dessine à son tour
              key={highlight.id}
              className="line-draw"
              type="monotone"
              dataKey="cat"
              name={highlight.name}
              stroke={highlight.color}
              strokeWidth={2.5}
              // Un point par jour dépensé seulement
              dot={({ key, cx, cy, value }) => (value ? <circle key={key} cx={cx} cy={cy} r={3} fill={highlight.color} stroke={t.surface} strokeWidth={1.5} /> : <g key={key} />)}
              activeDot={{ r: 4.5, strokeWidth: 3, stroke: t.surface, fill: highlight.color }}
              label={label}
              isAnimationActive={false}
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
