import { useEffect, useId, useRef } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';
import ChartBox from './ChartBox';
import ChartTooltip from './ChartTooltip';
import { niceTicks } from './BalanceChart';
import { useChartTheme } from '../../hooks/useChartTheme';
import { ensure } from '../../theme/themes';
import { compact, dayLabel } from '../../utils/format';

export const GOLD = '#C8921A';
export const SILVER = '#8C97A5';
// Reflets métalliques : sombre, teinte, éclat, teinte, sombre
export const GOLD_STOPS = ['#8A5F08', '#D9A21B', '#FFF0B3', '#D9A21B', '#8A5F08'];
export const SILVER_STOPS = ['#66717F', '#A3AEBB', '#F4F7FA', '#A3AEBB', '#66717F'];
const SHEEN = 220; // largeur d'un reflet, en px

/**
 * Dégradé métallique dont le reflet glisse en continu (repère en px : marche aussi sur un trait plat).
 * Animé image par image : Safari sur iPhone ne rejoue pas de façon fiable un dégradé animé en SMIL.
 * Arrêté quand le graphique sort de l'écran.
 */
export function Metal({ id, stops, seconds, span = SHEEN, slope = 0.35 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const svg = el?.ownerSVGElement;
    if (!svg) return undefined;
    let raf = 0;
    let last = 0;
    const tick = (now) => {
      raf = requestAnimationFrame(tick);
      if (now - last < 30) return; // une trentaine d'images par seconde suffit
      last = now;
      const d = ((now / 1000 / seconds) % 1) * span;
      el.setAttribute('gradientTransform', `translate(${d.toFixed(1)} ${(d * slope).toFixed(1)})`);
    };
    const start = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => (e.isIntersecting ? start() : cancelAnimationFrame(raf)));
    if (io) io.observe(svg);
    else start();
    return () => {
      io?.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [seconds, span, slope]);
  // Le motif doit se répéter à l'identique après un glissement de (span, span × slope)
  return (
    <linearGradient ref={ref} id={id} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={span} y2={span * slope} spreadMethod="repeat">
      {stops.map((c, i) => (
        <stop key={i} offset={i / (stops.length - 1)} stopColor={c} />
      ))}
    </linearGradient>
  );
}

/** Achat du jour : une tige qui pousse et une pièce d'or qui tombe dessus, avec son montant. */
function Coin({ x, y, width, height, payload, gold, ink, surface, vertical }) {
  if (!payload.invest) return null;
  const cx = x + width / 2;
  const delay = `${0.15 + payload.order * 0.12}s`;
  const ly = y - 14;
  return (
    <g>
      <rect x={cx - 2.5} y={y} width={5} height={Math.max(0, height)} rx={2.5} fill={gold} className="invest-stem" style={{ animationDelay: delay }} />
      <g className="invest-coin" style={{ animationDelay: delay }}>
        <circle cx={cx} cy={y} r={9} fill={gold} stroke={surface} strokeWidth={2} />
        <circle cx={cx} cy={y} r={5.5} fill="none" stroke="#7A5406" strokeOpacity={0.55} strokeWidth={1} />
        <text
          x={cx}
          y={ly}
          textAnchor={vertical ? 'start' : 'middle'}
          dominantBaseline={vertical ? 'central' : undefined}
          transform={vertical ? `rotate(-90 ${cx} ${ly})` : undefined}
          fontSize={11}
          fontWeight={700}
          fill={ink}
          stroke={surface}
          strokeWidth={3}
          paintOrder="stroke"
        >
          {Math.round(payload.invest).toLocaleString('fr-FR')}
        </text>
      </g>
    </g>
  );
}

/**
 * Investissements dans le temps : pièces d'or pour les achats du jour, ligne d'argent pour le cumul.
 * `data` : [{ date, invest, cumul, order }], `order` étant le rang du jour d'achat.
 */
export default function InvestChart({ data, height = 280 }) {
  const t = useChartTheme();
  const id = useId().replace(/:/g, '');
  const gold = `url(#gold-${id})`;
  const silver = `url(#silver-${id})`;
  const max = Math.max(0, ...data.map((d) => d.cumul));
  const { domain, ticks } = niceTicks(0, max * 1.1, true);
  const vertical = data.filter((d) => d.invest).length > 4;
  const solid = { invest: GOLD, cumul: SILVER };

  return (
    <ChartBox height={height}>
      <ComposedChart data={data} margin={{ top: vertical ? 62 : 34, right: 24, left: 0, bottom: 0 }}>
        <defs>
          <Metal id={`gold-${id}`} stops={GOLD_STOPS} seconds={2.6} />
          <Metal id={`silver-${id}`} stops={SILVER_STOPS} seconds={3.8} />
        </defs>
        <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
        <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={32} dy={8} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis domain={domain} ticks={ticks} tickFormatter={compact} width={44} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          content={({ payload, ...rest }) => (
            <ChartTooltip {...rest} payload={payload?.filter((p) => p.value > 0).map((p) => ({ ...p, color: solid[p.dataKey] }))} labelFormatter={dayLabel} />
          )}
          cursor={{ stroke: t.cursor, strokeDasharray: '4 4', fill: 'transparent' }}
        />
        <Line type="stepAfter" dataKey="cumul" name="Cumul" stroke={silver} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, fill: SILVER, stroke: t.surface, strokeWidth: 2 }} className="invest-line" isAnimationActive={false} />
        <Bar dataKey="invest" name="Investi ce jour" fill={GOLD} shape={<Coin gold={gold} ink={ensure(GOLD, t.surface, 4.5)} surface={t.surface} vertical={vertical} />} isAnimationActive={false} />
      </ComposedChart>
    </ChartBox>
  );
}
