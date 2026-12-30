import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import Card from './ui/Card';
import InView from './ui/InView';
import Amount from './ui/Amount';
import Segmented from './ui/Segmented';
import DailyChart from './charts/DailyChart';
import InvestChart, { GOLD, SILVER } from './charts/InvestChart';
import ChartTooltip from './charts/ChartTooltip';
import { CategoryWeights } from './charts/ExplodedPie';
import { useChartTheme } from '../hooks/useChartTheme';
import { byCategoryRange, isSpending } from '../utils/stats';
import { NATURES, parseInvestmentNote } from '../utils/investments';
import { compact, dayLabel, monthKey, monthLabel, relativeDayLabel } from '../utils/format';

const VIEWS = [
  { value: 'total', label: 'Totales' },
  { value: 'category', label: 'Par catégorie' },
  { value: 'day', label: 'Par jour' },
  { value: 'invest', label: <>Invest<span className="hidden sm:inline">issements</span></> },
];
const TOP = 6; // catégories distinguées dans les barres, le reste va dans « Autres »
const DAYS_STEP = 7; // jours affichés d'un coup dans la vue « Par jour »
const MAX_DAILY_BARS = 62; // au-delà, une barre par mois
const OTHER = { id: '__autres', name: 'Autres', color: '#9ca3af' };

/** Barres empilées par catégorie : une par jour, ou une par mois sur une longue période. */
function CategoryBars({ daily, spending, cats, height = 280 }) {
  const t = useChartTheme();
  const monthly = daily.length > MAX_DAILY_BARS;
  const { rows, groups } = useMemo(() => {
    const top = cats.slice(0, TOP);
    const groups = (cats.length > TOP ? [...top, OTHER] : top).map((c, i) => ({ ...c, slot: `c${i}` }));
    const slotOf = new Map(groups.map((c) => [c.id, c.slot]));
    // Chaque barre a une valeur pour chaque catégorie (0 par défaut), sinon l'empilement est faux
    const empty = Object.fromEntries(groups.map((c) => [c.slot, 0]));
    const keyOf = (date) => (monthly ? monthKey(date) : date);
    const byKey = new Map(daily.map((d) => [keyOf(d.date), { key: keyOf(d.date), ...empty }]));
    for (const tx of spending) {
      const row = byKey.get(keyOf(tx.date));
      if (!row) continue;
      row[slotOf.get(tx.categoryId) ?? slotOf.get(OTHER.id)] += Number(tx.amount) || 0;
    }
    return { rows: [...byKey.values()], groups };
  }, [daily, spending, cats, monthly]);
  const label = monthly ? (k) => monthLabel(k, 'long') : dayLabel;

  // key : nouvelle période = nouveau graphique, sans infobulle de l'ancienne
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart key={`${rows[0]?.key}-${rows.length}`} data={rows} margin={{ top: 10, right: 14, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={t.grid} strokeDasharray="2 6" />
        <XAxis dataKey="key" tickFormatter={monthly ? (k) => monthLabel(k) : dayLabel} minTickGap={monthly ? 8 : 32} dy={8} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={compact} width={44} tick={{ fill: t.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip
          // Seules les catégories dépensées ce jour-là sont listées
          content={({ payload, ...rest }) => <ChartTooltip {...rest} payload={payload?.filter((p) => p.value > 0)} labelFormatter={label} />}
          cursor={{ fill: t.cursor, fillOpacity: 0.12 }}
        />
        {groups.map((c) => (
          <Bar key={c.id} dataKey={c.slot} name={c.name} stackId="cat" fill={c.color} maxBarSize={34} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Liste des jours, du plus récent au plus ancien, avec la part de chaque catégorie. */
function DayList({ spending, cats }) {
  const [shown, setShown] = useState(DAYS_STEP);
  const days = useMemo(() => {
    const catById = new Map(cats.map((c) => [c.id, c]));
    const map = new Map();
    for (const tx of spending) {
      if (!map.has(tx.date)) map.set(tx.date, { date: tx.date, total: 0, parts: new Map() });
      const day = map.get(tx.date);
      const amount = Number(tx.amount) || 0;
      day.total += amount;
      day.parts.set(tx.categoryId, (day.parts.get(tx.categoryId) || 0) + amount);
    }
    return [...map.values()]
      .filter((d) => d.total > 0)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((d) => ({
        ...d,
        parts: [...d.parts].map(([id, value]) => ({ ...(catById.get(id) ?? OTHER), id, value })).sort((a, b) => b.value - a.value),
      }));
  }, [spending, cats]);
  const max = Math.max(1, ...days.map((d) => d.total));

  return (
    <>
      <ul className="flex flex-col gap-4">
        {days.slice(0, shown).map((d) => (
          <li key={d.date}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate first-letter:uppercase">{relativeDayLabel(d.date)}</span>
              <span className="serif shrink-0 text-[16px]"><Amount value={d.total} /></span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fg/10">
              <div className="grow-x flex h-full overflow-hidden rounded-full" style={{ width: `${(d.total / max) * 100}%` }}>
                {d.parts.map((p) => (
                  <span key={p.id} className="h-full" style={{ width: `${(p.value / d.total) * 100}%`, background: p.color }} />
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-fg-muted">
              {d.parts.map((p) => (
                <span key={p.id} className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
                  {p.name} <Amount value={p.value} className="num text-fg" />
                </span>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {days.length > shown && (
        <button type="button" onClick={() => setShown((n) => n + DAYS_STEP)} className="btn-ghost mt-4 w-full !py-2 text-xs">
          Voir plus de jours ({days.length - shown})
        </button>
      )}
    </>
  );
}

/** Investissements de la période : pièces d'or (achats) et ligne d'argent (cumul), puis la liste. */
function InvestView({ daily, investments }) {
  const data = useMemo(() => {
    const byDay = {};
    for (const t of investments) byDay[t.date] = (byDay[t.date] || 0) + (Number(t.amount) || 0);
    let cumul = 0;
    let order = 0;
    return daily.map(({ date }) => {
      const invest = byDay[date] || 0;
      cumul += invest;
      return { date, invest, cumul, order: invest ? order++ : 0 };
    });
  }, [daily, investments]);

  if (!investments.length) return <p className="py-8 text-center text-sm text-fg-muted">Aucun investissement sur cette période.</p>;
  return (
    <>
      <div className="mb-2 flex gap-4 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: GOLD }} />Investi ce jour</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-1 w-4 rounded-full" style={{ background: SILVER }} />Cumul</span>
      </div>
      <InvestChart data={data} />
      <ul className="mt-5 flex flex-col gap-3">
        {[...investments].sort((a, b) => b.date.localeCompare(a.date)).map((t) => {
          const info = parseInvestmentNote(t.note);
          return (
            <li key={t.id} className="flex items-center gap-3 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: GOLD }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{info?.name || t.note || 'Investissement'}</span>
                <span className="text-xs text-fg-muted">
                  {dayLabel(t.date)}
                  {info && ` · ${NATURES.find((x) => x.id === info.nature)?.label}`}
                </span>
              </span>
              <span className="serif shrink-0 text-[16px]"><Amount value={Number(t.amount) || 0} /></span>
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** Pastilles de catégories : une seule choisie à la fois, un second toucher la retire. */
function CategoryChips({ cats, value, onChange }) {
  return (
    <div role="group" aria-label="Afficher une catégorie sur la courbe" className="mb-4 flex gap-2 overflow-x-auto pb-1 sm:mr-[135px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {cats.map((c) => {
        const on = c.id === value;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : c.id)}
            className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-300 ease-out ${
              on ? 'text-fg' : 'border-line text-fg-muted hover:text-fg'
            }`}
            // Fond presque plein : lisible par-dessus la photo de la carte
            style={{ backgroundColor: 'rgb(var(--second) / 0.72)', ...(on ? { borderColor: c.color, boxShadow: `inset 0 0 0 1px ${c.color}` } : {}) }}
          >
            <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
            {c.name}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Dépenses quotidiennes de l'accueil, en quatre vues : totales, par catégorie, par jour,
 * et les investissements (comptés à part des dépenses).
 * `daily` : [{ date, expense }], un élément par jour de la période affichée.
 */
export default function DailySpending({ daily, transactions, categories, label }) {
  const [view, setView] = useState('total');
  // Sens du glissement : la nouvelle vue arrive du côté du bouton touché
  const [dir, setDir] = useState(1);
  const changeView = (next) => {
    const at = (v) => VIEWS.findIndex((o) => o.value === v);
    setDir(at(next) >= at(view) ? 1 : -1);
    setView(next);
  };
  const [picked, setPicked] = useState(null); // catégorie mise en avant sur la courbe totale
  const from = daily[0]?.date;
  const to = daily[daily.length - 1]?.date;
  const spending = useMemo(() => transactions.filter((t) => isSpending(t) && t.date >= from && t.date <= to), [transactions, from, to]);
  const investments = useMemo(() => transactions.filter((t) => t.type === 'expense' && t.invest && t.date >= from && t.date <= to), [transactions, from, to]);
  const cats = useMemo(() => byCategoryRange(spending, categories, from, to), [spending, categories, from, to]);
  // Catégorie absente de la période : on revient au total
  const selected = view === 'total' ? (cats.find((c) => c.id === picked) ?? null) : null;
  const curve = useMemo(() => {
    if (!selected) return daily;
    const byDay = {};
    for (const t of spending) if (t.categoryId === selected.id) byDay[t.date] = (byDay[t.date] || 0) + (Number(t.amount) || 0);
    return daily.map((d) => ({ ...d, cat: byDay[d.date] || 0 }));
  }, [daily, spending, selected]);
  const total =
    view === 'invest'
      ? investments.reduce((s, t) => s + (Number(t.amount) || 0), 0)
      : selected
        ? selected.value
        : daily.reduce((s, d) => s + (d.expense || 0), 0);
  const subtitle = { total: selected ? selected.name : 'Dépenses de chaque jour', category: 'Répartition par catégorie', day: 'Détail jour par jour', invest: 'Investissements' }[view];

  return (
    <Card
      className="relative isolate overflow-hidden"
      title="Dépenses quotidiennes"
      subtitle={`${subtitle} · ${label}`}
      action={
        <span className="serif text-[18px]">
          <Amount value={total} animate />
        </span>
      }
    >
      {/* Bateau en papier, derrière le contenu, en haut à droite (sous les pastilles sur téléphone) ;
          une version par mode clair / sombre, estompée derrière les listes */}
      {['clair', 'sombre'].map((mode) => (
        <img
          key={mode}
          src={`${import.meta.env.BASE_URL}bg-bateau-${mode}.webp`}
          alt=""
          aria-hidden="true"
          loading="lazy"
          className={`pointer-events-none boat-photo absolute right-1 top-[212px] -z-10 w-[150px] select-none transition-opacity duration-500 sm:right-2 sm:top-14 sm:w-[205px] ${view === 'total' ? 'opacity-90' : view === 'invest' ? 'opacity-0 sm:opacity-30' : 'opacity-30'} ${mode === 'clair' ? 'dark:hidden' : 'hidden dark:block'}`}
        />
      ))}
      <div className="-mt-1 mb-4 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Segmented size="sm" value={view} onChange={changeView} options={VIEWS} />
      </div>
      {/* key : l'animation d'entrée se rejoue à chaque changement de vue ou de période */}
      <InView>
      <div key={`${view}-${from}-${to}`} className="view-in" style={{ '--dx': `${dir * 32}px` }}>
        {view === 'total' && (
          <>
            {cats.length > 0 && <CategoryChips cats={cats} value={selected?.id} onChange={setPicked} />}
            <div className="chart-reveal">
              <DailyChart data={curve} height={280} highlight={selected} />
            </div>
          </>
        )}
        {(view === 'category' || view === 'day') && !cats.length && <p className="py-8 text-center text-sm text-fg-muted">Aucune dépense sur cette période.</p>}
        {view === 'category' && cats.length > 0 && (
          <>
            <div className="bars-rise">
              <CategoryBars daily={daily} spending={spending} cats={cats} />
            </div>
            <div className="mt-5">
              <CategoryWeights data={cats} />
            </div>
          </>
        )}
        {view === 'day' && cats.length > 0 && <DayList key={`${from}-${to}`} spending={spending} cats={cats} />}
        {view === 'invest' && <InvestView daily={daily} investments={investments} />}
      </div>
      </InView>
    </Card>
  );
}
