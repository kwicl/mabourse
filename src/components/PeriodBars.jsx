import { useId, useMemo } from 'react';
import { Bar, CartesianGrid, ComposedChart, Tooltip, XAxis, YAxis } from 'recharts';
import ChartBox from './charts/ChartBox';
import Card from './ui/Card';
import Amount from './ui/Amount';
import { niceTicks } from './charts/BalanceChart';
import { Metal } from './charts/InvestChart';
import { useChartTheme } from '../hooks/useChartTheme';
import { ensure } from '../theme/themes';
import { shiftMonth, totalsBetween } from '../utils/stats';
import { compact, monthKey, monthLabel } from '../utils/format';

const INCOME = '#1F3A7A'; // bleu marine
const EXPENSE = '#A9B0BA'; // gris
const SAVING = '#B4E61E'; // lime
// Investissements : or, traversé d'un fin éclat argent diamant
const INVEST_STOPS = ['#C8921A', '#E3B23C', '#D9A21B', '#C8921A', '#D9A21B', '#F3DC96', '#DCE6F2', '#FFFFFF', '#DCE6F2', '#F3DC96', '#D9A21B', '#C8921A'];
const swatch = (stops) => `linear-gradient(110deg, ${stops.join(', ')})`;
const DEFICIT = '#E0483E';
// Chiffres écrits dans les blocs : noirs, sauf sur le bleu marine où ils seraient illisibles
const BLACK = '#111111';
const INK = { income: '#FFFFFF', expense: BLACK, saving: BLACK, invested: BLACK };
// En milliers, sans virgule : 47 518 devient « 48k »
const thousands = (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(Math.round(v)));
const MAX_MONTHS = 24; // au-delà, une barre par année

/**
 * Découpe la période : une barre par mois (ou par année si elle est très longue).
 * Période d'un seul mois ou moins : une barre pour elle, à côté de la période précédente.
 */
function buildRows(transactions, range, label) {
  const { from, to, prevFrom, prevTo } = range;
  const row = (key, name, a, b) => ({ key, name, ...totalsBetween(transactions, a, b) });
  const first = monthKey(from);
  const last = monthKey(to);
  const days = (new Date(to) - new Date(from)) / 86400000 + 1;
  // Une semaine à cheval sur deux mois reste une seule barre
  if (first === last || days <= 14) {
    const current = row('current', label, from, to);
    return prevFrom ? [row('previous', 'Précédent', prevFrom, prevTo), current] : [current];
  }
  const months = [];
  for (let k = first; k <= last && months.length < 600; k = shiftMonth(k, 1)) months.push(k);
  const keys = months.length > MAX_MONTHS ? [...new Set(months.map((k) => k.slice(0, 4)))] : months;
  const clip = (a, b) => [a < from ? from : a, b > to ? to : b];
  // « -31 » convient à tous les mois : les dates ISO se comparent comme du texte
  // Plus de 12 mois : l'année est écrite au premier mois et à chaque janvier
  const dated = (k, i) => months.length > 12 && (i === 0 || k.endsWith('-01'));
  return keys.map((k, i) =>
    k.length === 4 ? row(k, k, ...clip(`${k}-01-01`, `${k}-12-31`)) : row(k, `${monthLabel(k)}${dated(k, i) ? ` ${k.slice(2, 4)}` : ''}`, ...clip(`${k}-01`, `${k}-31`)),
  );
}

// Part des revenus épargnée, en % entier ; null sans revenu
const savingRate = ({ income, net }) => (income > 0 ? Math.round((net / income) * 100) : null);
const percent = (v) => `${String(v).replace('-', '−')} %`;

// Éclats de diamant : position dans la barre (en part de largeur et de hauteur), taille, départ
const SPARKS = [
  [0.76, 0.22, 1, 0],
  [0.24, 0.74, 0.8, 2.2],
];

/** Petites étoiles argentées qui scintillent sur la barre dorée. */
function Sparkles({ x, y, width, height }) {
  const size = Math.min(5, width * 0.25);
  if (height < size * 3) return null;
  return SPARKS.slice(0, Math.max(1, Math.min(SPARKS.length, Math.floor(height / 60)))).map(([fx, fy, k, delay]) => {
    const r = size * k;
    const c = r * 0.2;
    return (
      <path
        key={delay}
        className="diamond-spark"
        style={{ animationDelay: `${delay}s` }}
        d={`M ${x + width * fx} ${y + height * fy - r} l ${c} ${r - c} l ${r - c} ${c} l ${c - r} ${c} l ${-c} ${r - c} l ${-c} ${c - r} l ${c - r} ${-c} l ${r - c} ${-c} Z`}
        fill="#fff"
        stroke="#9FB2C8"
        strokeWidth={0.6}
      />
    );
  });
}

/**
 * Une colonne : le bloc des revenus à gauche, dépenses + épargne à droite (même hauteur, car leur somme
 * fait les revenus), puis les investissements au-dessus, sur toute la largeur.
 */
function Stack({ x, width, background, payload, index, top, colors, surface, hidden }) {
  if (!background?.height) return null;
  const base = background.y + background.height;
  const px = (v) => (v / top) * background.height;
  const { expense, invested, income } = payload;
  const saving = hidden ? 0 : Math.max(0, income - expense);
  const deficit = !hidden && expense > income ? expense - income : 0;
  // Revenus masqués ou absents : les dépenses prennent toute la largeur
  const split = !hidden && income > 0;
  const half = split ? width / 2 : width;
  const right = { x: x + width - half, w: half };
  let y = base;
  const parts = [
    { id: 'expense', v: expense - deficit, fill: colors.expense },
    { id: 'deficit', v: deficit, fill: colors.expense, over: true },
    { id: 'saving', v: saving, fill: colors.saving },
  ]
    .filter((p) => p.v > 0)
    .map((p) => {
      const h = px(p.v);
      y -= h;
      return { ...p, ...right, y, h };
    });
  if (split) parts.push({ id: 'income', fill: colors.income, v: income, x, w: half, y: base - px(income), h: px(income) });
  let summit = Math.min(y, base - px(hidden ? 0 : income));
  if (invested > 0) {
    summit -= px(invested);
    parts.push({ id: 'invested', fill: colors.invested, v: invested, x, w: width, y: summit, h: px(invested) });
  }
  const rate = hidden ? null : savingRate(payload);
  // Montant écrit dans son bloc : à plat s'il y tient, sinon à la verticale, sinon il se lit au toucher
  const number = (value, { x: left, w, y: from, h }, color) => {
    const label = thousands(value);
    const long = (f) => label.length * f * 0.6;
    const flat = [11, 10, 9, 8].find((f) => w >= long(f) && h >= f + 1);
    const size = flat ?? [11, 9, 8].find((f) => h >= long(f) + 4 && w >= f);
    if (!size) return null;
    const narrow = !flat;
    const cx = left + w / 2;
    const cy = from + h / 2;
    return (
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" transform={narrow ? `rotate(-90 ${cx} ${cy})` : undefined} fontSize={size} fontWeight={700} fill={color}>
        {label}
      </text>
    );
  };
  return (
    <g>
      <g className="invest-stem" style={{ animationDelay: `${Math.min(index, 12) * 0.06}s` }}>
        {parts.map((p) => (
          <g key={p.id}>
            <rect x={p.x} y={p.y} width={p.w} height={p.h} rx={Math.min(4, p.h / 2)} fill={p.fill} stroke={surface} strokeWidth={1} />
            {p.id === 'invested' && <Sparkles x={p.x} y={p.y} width={p.w} height={p.h} />}
            {/* Dépense au-delà des revenus : liseré rouge en tirets, sur fond éclairci */}
            {p.over && <rect x={p.x + 1.5} y={p.y + 1.5} width={Math.max(0, p.w - 3)} height={Math.max(0, p.h - 3)} rx={3} fill="#fff" fillOpacity={0.75} />}
            {p.over && <rect x={p.x + 1.5} y={p.y + 1.5} width={Math.max(0, p.w - 3)} height={Math.max(0, p.h - 3)} rx={3} fill="none" stroke={colors.deficit} strokeWidth={2} strokeDasharray="5 3" />}
          </g>
        ))}
      </g>
      <g className="bar-number">
        {/* Taux d'épargne au sommet de la barre */}
        {rate !== null && (() => {
          const cx = x + width / 2;
          const upright = width >= 24;
          const ry = summit - (upright ? 11 : 7);
          return (
            <text x={cx} y={ry} textAnchor={upright ? 'middle' : 'start'} dominantBaseline="central" transform={upright ? undefined : `rotate(-90 ${cx} ${ry})`} fontSize={upright ? 13 : 10.5} fontWeight={800} fill={rate < 0 ? colors.deficitInk : colors.savingInk} stroke={surface} strokeWidth={3} paintOrder="stroke">
              {percent(rate)}
            </text>
          );
        })()}
        {expense > 0 && number(expense, { ...right, y: base - px(expense), h: px(expense) }, INK.expense)}
        {parts.filter((p) => ['income', 'saving', 'invested'].includes(p.id)).map((p) => <g key={p.id}>{number(p.v, p, INK[p.id])}</g>)}
      </g>
    </g>
  );
}

function Tip({ active, payload, colors, hidden }) {
  const d = payload?.[0]?.payload;
  if (!active || !d) return null;
  const lines = [
    ['Revenus', d.income, colors.income, true],
    ['Dépenses', d.expense, colors.expense],
    [d.net < 0 ? 'Déficit' : 'Épargne', d.net, d.net < 0 ? colors.deficit : colors.saving, true],
    ['Investissements', d.invested, colors.invested],
  ].filter(([name, v]) => name !== 'Investissements' || v > 0);
  return (
    <div className="rounded-xl border border-line surface-second px-3.5 py-2.5 text-xs shadow-lift backdrop-blur-md">
      <div className="mb-1.5 font-medium text-fg-muted first-letter:uppercase">{d.name}</div>
      {lines.map(([name, v, color, secret]) => (
        <div key={name} className="flex items-center gap-2 py-px">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
          <span className="text-fg-muted">{name}</span>
          <span className="serif ml-auto pl-3 text-[15px]"><Amount value={v} hidden={hidden && secret} /></span>
        </div>
      ))}
    </div>
  );
}

/**
 * Revenus, dépenses, épargne et investissements de la période choisie, dans une même barre.
 * Revenus en bleu marine, dépenses en gris, épargne en lime, investissements dorés avec des éclats argent diamant animés.
 * `hidden` : revenus et épargne masqués (ils ne sont alors ni écrits ni dessinés).
 */
export default function PeriodBars({ transactions, range, label, hidden = false }) {
  const t = useChartTheme();
  const id = useId().replace(/:/g, '');
  const colors = {
    // Seuils de contraste bas : le bleu marine, le gris et le lime gardent leur teinte sur carte claire ou sombre
    income: ensure(INCOME, t.surface, 2),
    expense: ensure(EXPENSE, t.surface, 1.3),
    saving: ensure(SAVING, t.surface, 1.3),
    savingInk: ensure(SAVING, t.surface, 4.5),
    invested: swatch(INVEST_STOPS),
    deficit: ensure(DEFICIT, t.surface, 3),
    deficitInk: ensure(DEFICIT, t.surface, 4.5),
  };
  const fills = { ...colors, invested: `url(#gold-${id})` }; // la barre dorée est animée, sa pastille non
  const rows = useMemo(
    () =>
      buildRows(transactions, range, label).map((r) => ({
        ...r,
        // Hauteur totale : le plus grand des revenus ou des dépenses, plus les investissements
        total: (hidden ? r.expense : Math.max(r.income, r.expense)) + r.invested,
      })),
    [transactions, range, label, hidden],
  );
  const sum = useMemo(() => totalsBetween(transactions, range.from, range.to), [transactions, range]);
  const rate = savingRate(sum);
  const { domain, ticks } = niceTicks(0, Math.max(0, ...rows.map((r) => r.total)), true);
  const legend = [
    { name: 'Revenus', value: sum.income, color: colors.income, secret: true },
    { name: 'Dépenses', value: sum.expense, color: colors.expense },
    { name: sum.net < 0 ? 'Déficit' : 'Épargne', value: sum.net, color: sum.net < 0 ? colors.deficit : colors.saving, secret: true },
    ...(sum.invested > 0 ? [{ name: 'Investissements', value: sum.invested, color: colors.invested }] : []),
  ];

  return (
    <Card
      title="Revenus, dépenses et épargne"
      subtitle={hidden ? `${label} · revenus et épargne masqués` : label}
      action={
        rate !== null && (
          <div className="shrink-0 text-right">
            <div className="serif text-[30px] font-semibold leading-none" style={{ color: hidden ? undefined : rate < 0 ? colors.deficitInk : colors.savingInk }}>
              {hidden ? '•• %' : percent(rate)}
            </div>
            <div className="mt-1 text-xs text-fg-muted">{!hidden && rate < 0 ? 'de déficit' : "d'épargne"}</div>
          </div>
        )
      }
    >
      <div className="-mt-1 mb-4 grid grid-cols-2 gap-x-4 gap-y-2 sm:flex sm:flex-wrap sm:gap-x-7">
        {legend.map((l) => (
          <div key={l.name} className="min-w-0">
            <span className="flex items-center gap-1.5 text-xs text-fg-muted">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: l.color }} />
              {l.name}
            </span>
            <span className="serif text-[17px]"><Amount value={l.value} hidden={hidden && l.secret} animate round /></span>
          </div>
        ))}
      </div>
      <ChartBox height={300}>
        {/* key : les barres repoussent à chaque changement de période */}
        <ComposedChart key={`${range.from}-${range.to}`} data={rows} margin={{ top: 34, right: 8, left: 0, bottom: 0 }} barCategoryGap="9%">
          <defs>
            <Metal id={`gold-${id}`} stops={INVEST_STOPS} seconds={3.2} span={70} slope={1.8} />
          </defs>
          <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
          <XAxis dataKey="key" tickFormatter={(k) => rows.find((r) => r.key === k)?.name ?? ''} minTickGap={5} dy={8} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={domain} ticks={ticks} tickFormatter={compact} width={44} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip content={<Tip colors={colors} hidden={hidden} />} cursor={{ fill: t.cursor, fillOpacity: 0.12 }} />
          <Bar
            dataKey="total"
            maxBarSize={84}
            shape={<Stack top={domain[1]} colors={fills} surface={t.surface} hidden={hidden} />}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartBox>
    </Card>
  );
}
