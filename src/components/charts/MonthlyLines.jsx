import { CartesianGrid, Customized, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { area, curveMonotoneX, line } from 'victory-vendor/d3-shape';
import { ensure } from '../../theme/themes';
import ChartTooltip from './ChartTooltip';
import { useChartTheme } from '../../hooks/useChartTheme';
import { compact, monthLabel } from '../../utils/format';

/**
 * Étiquette de valeur posée sur un point : pastille arrondie teintée de la couleur de la série.
 * `place` : 'above' ou 'below' ; `text` : texte affiché.
 */
export function PointLabel({ x, y, text, color, surface, place = 'above' }) {
  if (x == null || y == null || text == null) return null;
  const w = Math.max(30, String(text).length * 6.4 + 12);
  const h = 18;
  const top = place === 'above' ? y - h - 9 : y + 9;
  return (
    <g pointerEvents="none">
      <rect x={x - w / 2} y={top} width={w} height={h} rx={h / 2} fill={surface} stroke={color} strokeOpacity="0.55" strokeWidth="1" />
      <text x={x} y={top + h / 2 + 3.6} textAnchor="middle" fontSize="10.5" fontWeight="600" fill={color} className="num">
        {text}
      </text>
    </g>
  );
}

/** Couleur du meilleur mois (doré), commune aux graphiques mensuels. */
export const BEST = '#D9A21B';

/** Point d'une courbe : le meilleur mois est cerclé de doré et grossi. */
export function monthDot({ color, surface, best, bestKey }) {
  return function Dot({ cx, cy, payload, index }) {
    if (cx == null || cy == null) return null;
    const isBest = payload?.key === bestKey;
    return isBest ? (
      <g key={`b-${index}`}>
        <circle cx={cx} cy={cy} r={8.5} fill={best} fillOpacity={0.22} />
        <circle cx={cx} cy={cy} r={5.5} fill={color} stroke={best} strokeWidth={3} />
      </g>
    ) : (
      <circle key={`d-${index}`} cx={cx} cy={cy} r={4} fill={color} stroke={surface} strokeWidth={2.5} />
    );
  };
}

/** Étiquette « Meilleur mois » en haut du trait vertical doré. */
export function BestLabel({ viewBox, color, surface }) {
  if (!viewBox) return null;
  const { x, y } = viewBox;
  const w = 92;
  return (
    <g pointerEvents="none">
      <rect x={x - w / 2} y={y - 26} width={w} height={18} rx={9} fill={color} />
      <text x={x} y={y - 13.5} textAnchor="middle" fontSize="10" fontWeight="700" fill={surface}>
        ★ Meilleur mois
      </text>
    </g>
  );
}

const SAVING = '#2E9D62';
const DEFICIT = '#E0483E';

/**
 * Zone entre les deux courbes : verte hachurée là où les revenus dépassent les dépenses (épargne),
 * rouge en tirets là où les dépenses dépassent les revenus. La bande entière est découpée par la
 * courbe des revenus : sous elle = épargne, au-dessus = déficit (les croisements tombent juste).
 */
function SavingBand({ formattedGraphicalItems, offset, surface, green, red }) {
  const pts = (key) => formattedGraphicalItems?.find((g) => g.item?.props?.dataKey === key)?.props?.points ?? [];
  const inc = pts('income').filter((p) => p.y != null);
  const exp = pts('expense').filter((p) => p.y != null);
  if (inc.length < 2 || inc.length !== exp.length) return null;

  const top = offset.top - 40;
  const bottom = offset.top + offset.height + 40;
  const band = area().x((p) => p.x).y0((_, i) => exp[i].y).y1((p) => p.y).curve(curveMonotoneX)(inc);
  const incLine = line().x((p) => p.x).y((p) => p.y).curve(curveMonotoneX)(inc);
  const x0 = inc[0].x;
  const x1 = inc[inc.length - 1].x;
  // Sous la courbe des revenus (y plus grand) / au-dessus
  const below = `${incLine} L ${x1} ${bottom} L ${x0} ${bottom} Z`;
  const above = `${incLine} L ${x1} ${top} L ${x0} ${top} Z`;

  return (
    // Apparaît une fois les courbes dessinées ; la clé relance l'apparition quand les données changent
    <g pointerEvents="none" className="ml-band" key={inc.map((p) => Math.round(p.y)).join('-')}>
      <defs>
        <pattern id="ml-save" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="7" height="7" fill={green} fillOpacity="0.1" />
          <line x1="0" y1="0" x2="0" y2="7" stroke={green} strokeOpacity="0.45" strokeWidth="2" />
        </pattern>
        <pattern id="ml-deficit" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="8" height="8" fill={red} fillOpacity="0.1" />
          <line x1="0" y1="0" x2="0" y2="8" stroke={red} strokeOpacity="0.7" strokeWidth="1.4" strokeDasharray="2.5 2.5" />
        </pattern>
        <clipPath id="ml-below"><path d={below} /></clipPath>
        <clipPath id="ml-above"><path d={above} /></clipPath>
      </defs>
      <path d={band} fill="url(#ml-save)" clipPath="url(#ml-below)" />
      <path d={band} fill="url(#ml-deficit)" clipPath="url(#ml-above)" />
      <path d={band} fill="none" stroke={red} strokeWidth="1" strokeDasharray="4 3" strokeOpacity="0.8" clipPath="url(#ml-above)" />
    </g>
  );
}

/** Revenus et dépenses par mois en courbes, avec la valeur sur chaque point. */
export default function MonthlyLines({ data, bestKey, height = 300 }) {
  const t = useChartTheme();
  const best = ensure(BEST, t.surface, 3);
  const dense = data.length > 14;
  const dot = (color) => ({ r: 4, strokeWidth: 2.5, stroke: t.surface, fill: color });
  // La plus haute des deux valeurs du mois porte son étiquette au-dessus, l'autre en dessous
  const label = (key, color) =>
    function Label({ x, y, index }) {
      const d = data[index];
      if (!d) return null;
      // Longue période : seules les valeurs du meilleur mois restent affichées (les autres au survol)
      if (dense && d.key !== bestKey) return null;
      const other = key === 'income' ? d.expense : d.income;
      const place = d[key] >= other ? 'above' : 'below';
      return <PointLabel x={x} y={y} text={compact(d[key])} color={color} surface={t.surface} place={place} />;
    };

  // Haut de l'axe arrondi (paliers ronds, divisibles par 4), avec de la place pour les étiquettes
  const raw = Math.max(1, ...data.flatMap((d) => [d.income, d.expense])) * 1.12;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const top = [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((k) => k * mag).find((v) => v >= raw);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 40, right: 22, left: 0, bottom: 4 }}>
        <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
        <XAxis dataKey="key" tickFormatter={(k) => (data.length > 12 ? `${monthLabel(k)} ${k.slice(2, 4)}` : monthLabel(k))} minTickGap={8} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} dy={8} padding={{ left: 18, right: 0 }} />
        <YAxis domain={[0, top]} ticks={[0, top / 4, top / 2, (top * 3) / 4, top]} tickFormatter={compact} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={44} />
        <Tooltip content={<ChartTooltip labelFormatter={(k) => monthLabel(k, 'long')} />} cursor={{ stroke: t.cursor, strokeDasharray: '4 4' }} />
        {bestKey && (
          <ReferenceLine x={bestKey} stroke={best} strokeWidth={1.5} strokeDasharray="4 4" label={<BestLabel color={best} surface={t.surface} />} />
        )}
        <Customized component={<SavingBand surface={t.surface} green={ensure(SAVING, t.surface, 3)} red={ensure(DEFICIT, t.surface, 3)} />} />
        <Line type="monotone" dataKey="income" name="Revenus" stroke={t.income} strokeWidth={2.5} strokeLinecap="round" dot={monthDot({ color: t.income, surface: t.surface, best, bestKey })} activeDot={{ ...dot(t.income), r: 5.5 }} animationDuration={800}>
          <LabelList dataKey="income" content={label('income', t.incomeInk)} />
        </Line>
        <Line type="monotone" dataKey="expense" name="Dépenses" stroke={t.expense} strokeWidth={2.5} strokeLinecap="round" dot={monthDot({ color: t.expense, surface: t.surface, best, bestKey })} activeDot={{ ...dot(t.expense), r: 5.5 }} animationDuration={800}>
          <LabelList dataKey="expense" content={label('expense', t.expenseInk)} />
        </Line>
      </LineChart>
    </ResponsiveContainer>
  );
}
