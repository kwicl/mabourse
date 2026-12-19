import { useEffect, useMemo, useRef, useState } from 'react';
import { Area, AreaChart, CartesianGrid, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Card from '../components/ui/Card';
import Segmented from '../components/ui/Segmented';
import MonthPicker from '../components/MonthPicker';
import MonthlyLines, { BEST, BestLabel, PointLabel, monthDot } from '../components/charts/MonthlyLines';
import CategoryDonut from '../components/charts/CategoryDonut';
import CategoryIcon from '../components/ui/CategoryIcon';
import { useFinance } from '../context/FinanceContext';
import { useChartTheme } from '../hooks/useChartTheme';
import { byCategory, monthlySeries, monthlySeriesBetween, shiftMonth, yearsWithData } from '../utils/stats';
import { monthKey, monthLabel, pct, todayISO } from '../utils/format';
import Amount from '../components/ui/Amount';
import Confetti from '../components/ui/Confetti';
import { ensure } from '../theme/themes';

const SAVING = '#2E9D62';
const NEGATIVE = '#E0483E';
const SAVING_PHOTO = '/categories/epargne.jpg';
const RATE_H = 230;

function SavingsRate({ data, bestKey }) {
  const t = useChartTheme();
  const rows = data.map((d) => ({ key: d.key, rate: d.income ? Math.round((d.net / d.income) * 1000) / 10 : 0 }));
  // Axe en paliers de 20 % (place au-dessus pour les étiquettes)
  const rates = rows.map((r) => r.rate);
  const lo = Math.min(0, Math.floor(Math.min(...rates, 0) / 20) * 20);
  const hi = Math.max(20, Math.ceil((Math.max(...rates, 0) + 10) / 20) * 20);
  const ticks = Array.from({ length: (hi - lo) / 20 + 1 }, (_, i) => lo + i * 20);
  const green = ensure(SAVING, t.surface, 3);
  const ink = ensure(SAVING, t.surface, 4.5);
  const red = ensure(NEGATIVE, t.surface, 3);
  const redInk = ensure(NEGATIVE, t.surface, 4.5);
  const best = ensure(BEST, t.surface, 3);
  // Courbe verte au-dessus de 0 %, rouge en dessous (dégradé coupé net à la hauteur du zéro)
  const rMax = Math.max(...rates);
  const rMin = Math.min(...rates);
  const zero = rMax <= 0 ? 0 : rMin >= 0 ? 1 : rMax / (rMax - rMin);
  // Largeur du graphique : la photo de l'aire couvre tout le graphique, sans se répéter
  const box = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width) || 600));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={box}>
    <ResponsiveContainer width="100%" height={RATE_H}>
      <AreaChart data={rows} margin={{ top: 40, right: 22, left: 0, bottom: 4 }}>
        <defs>
          {/* Aire : photo de tirelire en gris, voilée de vert (plus dense sous la courbe) */}
          <pattern id="ratePhoto" patternUnits="userSpaceOnUse" x="0" y="0" width={w} height={RATE_H}>
            <image href={SAVING_PHOTO} x="0" y="0" width={w} height={RATE_H} preserveAspectRatio="xMidYMid slice" />
            <rect width={w} height={RATE_H} fill="url(#rateVeil)" />
          </pattern>
          <linearGradient id="rateStroke" x1="0" y1="0" x2="0" y2="1">
            <stop offset={zero} stopColor={green} />
            <stop offset={zero} stopColor={red} />
          </linearGradient>
          <linearGradient id="rateVeil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={green} stopOpacity={0.35} />
            <stop offset="100%" stopColor={t.surface} stopOpacity={0.55} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
        <XAxis dataKey="key" tickFormatter={(k) => monthLabel(k)} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} dy={8} padding={{ left: 18, right: 0 }} />
        <YAxis domain={[lo, hi]} ticks={ticks} tickFormatter={(v) => `${v}%`} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} width={40} />
        <Tooltip
          cursor={{ stroke: t.cursor, strokeDasharray: '4 4' }}
          content={({ active, payload, label }) =>
            active && payload?.length ? (
              <div className="rounded-xl border border-line surface-second px-3.5 py-2.5 text-xs shadow-lift backdrop-blur-md">
                <div className="mb-1 capitalize text-fg-muted">{monthLabel(label, 'long')}</div>
                <div className="serif text-[15px]">{payload[0].value} % épargné</div>
              </div>
            ) : null
          }
        />
        {bestKey && <ReferenceLine x={bestKey} stroke={best} strokeWidth={1.5} strokeDasharray="4 4" label={<BestLabel color={best} surface={t.surface} />} />}
        <ReferenceLine y={0} stroke={t.cursor} />
        <Area
          type="monotone"
          dataKey="rate"
          stroke="url(#rateStroke)"
          strokeWidth={2.5}
          fill="url(#ratePhoto)"
          fillOpacity={1}
          dot={(p) => monthDot({ color: p.payload?.rate < 0 ? red : green, surface: t.surface, best, bestKey })(p)}
          activeDot={{ r: 5.5, fill: green, stroke: t.surface, strokeWidth: 2.5 }}
        >
          <LabelList
            dataKey="rate"
            content={({ x, y, value, index }) =>
              // Longue période : seuls le meilleur mois et les mois négatifs gardent leur valeur
              rows.length > 14 && rows[index]?.key !== bestKey && value >= 0 ? null : (
              <PointLabel x={x} y={y} text={`${String(value).replace('.', ',')} %`} color={value < 0 ? redInk : ink} surface={t.surface} place={value < 0 ? 'below' : 'above'} />
              )
            }
          />
        </Area>
      </AreaChart>
    </ResponsiveContainer>
    </div>
  );
}

export default function Stats() {
  const chart = useChartTheme();
  const { transactions, categories } = useFinance();
  const [count, setCount] = useState(6);
  const [month, setMonth] = useState(monthKey(todayISO()));
  const [type, setType] = useState('expense');

  // Période : 3 / 6 / 12 derniers mois, une année (si elle a des opérations) ou tout l'historique
  const years = useMemo(() => yearsWithData(transactions), [transactions]);
  const series = useMemo(() => {
    const now = monthKey(todayISO());
    if (typeof count === 'number') return monthlySeries(transactions, count);
    if (count === 'all') {
      const first = transactions.reduce((m, t) => (t.date && t.date < m ? t.date : m), todayISO());
      return monthlySeriesBetween(transactions, monthKey(first), now);
    }
    const end = `${count}-12` < now ? `${count}-12` : now;
    return monthlySeriesBetween(transactions, `${count}-01`, end);
  }, [transactions, count]);
  const cats = useMemo(() => byCategory(transactions, categories, month, type), [transactions, categories, month, type]);
  const prevCats = useMemo(
    () => Object.fromEntries(byCategory(transactions, categories, shiftMonth(month, -1), type).map((c) => [c.id, c.value])),
    [transactions, categories, month, type],
  );

  const avg = (k) => series.reduce((s, d) => s + d[k], 0) / (series.length || 1);
  const best = series.reduce((b, d) => (d.net > (b?.net ?? -Infinity) ? d : b), null);

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          ['Revenu moyen', <Amount value={avg('income')} />, '', chart.incomeInk],
          ['Dépense moyenne', <Amount value={avg('expense')} />, '', chart.expenseInk],
          ['Épargne moyenne', <Amount value={avg('net')} />, ''],
          ['Meilleur mois', best ? monthLabel(best.key, 'long') : '—', 'capitalize'],
        ].map(([label, value, cls, color], i) => (
          <div key={label} className="glass glass-hover animate-fade-up relative overflow-hidden p-5 sm:p-6" style={{ animationDelay: `${i * 60}ms` }}>
            {/* Meilleur mois : confettis derrière et « Bravo ! » */}
            {label === 'Meilleur mois' && best && <Confetti className="opacity-80" />}
            <span className="label relative flex items-center justify-between gap-2">
              {label}
              {label === 'Meilleur mois' && best && <span className="best-bravo text-[12px] font-extrabold normal-case tracking-normal text-accent">🎉 Bravo !</span>}
            </span>
            <div className={`serif relative mt-3 truncate text-[22px] sm:text-[30px] ${cls}`} style={color ? { color } : undefined}>{value}</div>
          </div>
        ))}
      </div>

      <Card
        title="Revenus vs dépenses"
        subtitle="Comparaison mois par mois"
        action={
          <div className="-mr-2 max-w-[62vw] overflow-x-auto pr-2 [scrollbar-width:none] sm:max-w-none [&::-webkit-scrollbar]:hidden">
            <Segmented
              size="sm"
              value={count}
              onChange={setCount}
              options={[
                { value: 3, label: '3M' },
                { value: 6, label: '6M' },
                { value: 12, label: '12M' },
                ...years.map((y) => ({ value: y, label: y })),
                ...(years.length > 1 ? [{ value: 'all', label: 'Tout' }] : []),
              ]}
            />
          </div>
        }
      >
        <MonthlyLines data={series} bestKey={best?.key} height={330} />
        <div className="mt-3 flex justify-center gap-5 text-xs text-fg-muted">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: chart.income }} />Revenus</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: chart.expense }} />Dépenses</span>
        </div>
      </Card>

      <Card title="Taux d'épargne" subtitle="Part des revenus conservée">
        <SavingsRate data={series} bestKey={best?.key} />
      </Card>

      <div>
        <Card
          title="Répartition détaillée"
          action={
            <Segmented
              size="sm"
              value={type}
              onChange={setType}
              options={[
                { value: 'expense', label: 'Dépenses' },
                { value: 'income', label: 'Revenus' },
              ]}
            />
          }
        >
          <div className="mb-5">
            <MonthPicker value={month} onChange={setMonth} />
          </div>
          <CategoryDonut data={cats} limit={8} height={230} />
        </Card>

      </div>

      <Card title="Comparaison par catégorie" subtitle={`${monthLabel(month, 'long')} vs ${monthLabel(shiftMonth(month, -1), 'long')}`}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-sm">
            <thead>
              <tr className="text-left">
                <th className="label pb-3 font-medium">Catégorie</th>
                <th className="label pb-3 text-right font-medium">Mois précédent</th>
                <th className="label pb-3 text-right font-medium">Ce mois</th>
                <th className="label pb-3 text-right font-medium">Variation</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => {
                const prev = prevCats[c.id] || 0;
                const diff = prev ? (c.value - prev) / prev : NaN;
                const up = diff > 0;
                const good = type === 'expense' ? !up : up;
                return (
                  <tr key={c.id} className="border-t border-line transition-colors duration-300 hover:bg-fg/10">
                    <td className="py-2.5">
                      <span className="flex items-center gap-3">
                        <CategoryIcon icon={c.icon} color={c.color} size={30} />
                        {c.name}
                      </span>
                    </td>
                    <td className="num py-2.5 text-right text-fg-muted"><Amount value={prev} /></td>
                    <td className="num py-2.5 text-right font-medium"><Amount value={c.value} /></td>
                    <td className={`num py-2.5 text-right ${Number.isFinite(diff) ? (good ? 'text-success' : 'text-error') : 'text-fg-muted'}`}>
                      {Number.isFinite(diff) ? pct(diff) : 'nouveau'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {!cats.length && <p className="py-8 text-center text-sm text-fg-muted">Aucune donnée pour ce mois.</p>}
        </div>
      </Card>
    </div>
  );
}
