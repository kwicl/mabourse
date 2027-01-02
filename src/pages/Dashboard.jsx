import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowDownRight, ArrowUpRight, Eye, EyeOff, Scale, Wallet } from 'lucide-react';
import Card from '../components/ui/Card';
import KpiCard from '../components/KpiCard';
import IncomeFlow from '../components/IncomeFlow';
import BourseCard from '../components/BourseCard';
import { useInvestments } from '../hooks/useInvestments';
import BalanceChart, { seriesColors } from '../components/charts/BalanceChart';
import DailySpending from '../components/DailySpending';
import PeriodBars from '../components/PeriodBars';
import { useChartTheme } from '../hooks/useChartTheme';
import CategoryDonut from '../components/charts/CategoryDonut';
import TransactionList from '../components/transactions/TransactionList';
import BudgetBar from '../components/BudgetBar';
import { useFinance } from '../context/FinanceContext';
import { navigate } from '../hooks/useHashRoute';
import { accountBalances, byCategory, byCategoryRange, seriesBetween, totalBalance, totalsBetween } from '../utils/stats';
import { monthKey, pct, signedMoney, todayISO } from '../utils/format';
import { usePeriod } from '../hooks/usePeriod';
import Amount from '../components/ui/Amount';
import PeriodPicker from '../components/PeriodPicker';

const change = (cur, prev) => (prev ? (cur - prev) / Math.abs(prev) : NaN);

const HIDE_KEY = 'mabourse-hide-private';
const PRIVATE_SERIES = ['balance', 'income'];
const store = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* stockage indisponible */
  }
};

const SERIES = [
  { key: 'balance', label: 'Solde' },
  { key: 'income', label: 'Revenus' },
  { key: 'expense', label: 'Dépenses' },
];

/** Boutons d'affichage des séries (au moins une reste active). */
function SeriesToggle({ visible, onToggle, totals, masked = [], series = SERIES }) {
  const base = seriesColors(useChartTheme());
  const colors = base;
  return (
    <div className="flex flex-wrap gap-2">
      {series.map(({ key, label }) => {
        const on = visible[key];
        return (
          <button
            key={key}
            type="button"
            onClick={() => onToggle(key)}
            aria-pressed={on}
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-300 ease-out ${
              on
                ? 'border-transparent bg-accent text-on-accent shadow-soft'
                : 'border-transparent bg-transparent text-fg-muted hover:bg-fg/10 hover:text-fg'
            }`}
          >
            <span
              className="h-2 w-2 rounded-full transition-opacity duration-300"
              style={{ background: colors[key], opacity: on ? 1 : 0.35 }}
            />
            {label}
            <span className={`serif text-[14px] ${on ? '' : 'opacity-60'}`}><Amount value={totals[key]} hidden={masked.includes(key)} animate /></span>
          </button>
        );
      })}
    </div>
  );
}

export default function Dashboard({ onEdit }) {
  const { transactions, categories, accounts, budgets, categoryById } = useFinance();
  const { period, range: r } = usePeriod(transactions);
  const hasStocks = useInvestments().stocks.length > 0;
  // Solde, revenus et cash flow masqués par défaut (confidentialité) ; le choix est mémorisé sur l'appareil
  const [hidePrivate, setHidePrivate] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) !== '0';
    } catch {
      return true;
    }
  });
  const togglePrivate = () =>
    setHidePrivate((h) => {
      store(HIDE_KEY, h ? '0' : '1');
      return !h;
    });
  const eyeButton = (
    <button
      type="button"
      onClick={togglePrivate}
      className="flex h-7 w-7 items-center justify-center rounded-full text-fg-muted transition-all duration-300 ease-out hover:bg-fg/10 hover:text-fg"
      aria-label={hidePrivate ? 'Afficher les montants' : 'Masquer les montants'}
      title={hidePrivate ? 'Afficher les montants' : 'Masquer les montants'}
    >
      {hidePrivate ? <EyeOff size={15} strokeWidth={1.8} /> : <Eye size={15} strokeWidth={1.8} />}
    </button>
  );
  const [visible, setVisible] = useState({ balance: true, income: false, expense: false });
  const toggleSeries = (key) =>
    setVisible((v) => {
      const next = { ...v, [key]: !v[key] };
      return Object.values(next).some(Boolean) ? next : v;
    });

  const m = monthKey(todayISO());
  const s = useMemo(() => {
    const cur = totalsBetween(transactions, r.from, r.to);
    const prev = r.prevFrom ? totalsBetween(transactions, r.prevFrom, r.prevTo) : null;
    const series = seriesBetween(accounts, transactions, r.chartFrom ?? r.from, r.to);
    const balance = totalBalance(accounts, transactions);
    const endBalance = series[series.length - 1]?.balance ?? balance;
    return {
      cur,
      prev,
      series,
      balance,
      delta: cur.net,
      totals: { balance: endBalance, income: cur.income, expense: cur.expense },
      daily: series.map((d) => ({ date: d.date, expense: d.dayExpense })),
      // Couleur propre à chaque catégorie (src/utils/categoryVisual.js)
      rangeCats: byCategoryRange(transactions, categories, r.from, r.to),
      cats: byCategory(transactions, categories, m),
      accs: accountBalances(accounts, transactions),
      recent: [...transactions].sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 6),
    };
  }, [transactions, categories, accounts, m, r]);
  // Un seul jour : les courbes couvrent les 7 derniers jours
  const chartLabel = r.chartFrom ? '7 derniers jours' : period.label;
  const trend = (k) => (s.prev ? change(s.cur[k], s.prev[k]) : NaN);

  const spentBy = Object.fromEntries(s.cats.map((c) => [c.id, c.value]));
  const topBudgets = budgets
    .map((b) => ({ ...b, spent: spentBy[b.categoryId] || 0 }))
    .sort((a, b) => b.spent / b.amount - a.spent / a.amount)
    .slice(0, 4);

  return (
    <div className="flex flex-col gap-5">
      {/* Sélecteur de période global, partagé avec la page Opérations */}
      <PeriodPicker />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
        {/* Dépenses de la période mises en avant */}
        <div className={`glass glass-hover animate-fade-up relative col-span-2 min-w-0 overflow-hidden p-5 sm:p-6 ${hasStocks ? 'sm:col-span-3' : 'sm:col-span-6'}`}>
          {/* Teinte propre aux dépenses : voile rouge + liseré, posés sur le verre du thème */}
          <div
            className="pointer-events-none absolute inset-0 rounded-[inherit] border border-error/60"
            style={{ background: 'linear-gradient(140deg, rgb(var(--error) / 0.45), rgb(var(--error) / 0.2) 55%, rgb(var(--error) / 0.08))' }}
          />
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-70 blur-3xl"
            style={{ background: 'radial-gradient(circle, rgb(var(--error) / 0.3), transparent 70%)' }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="label">Dépenses · {period.label}</span>
            <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-error/15 text-error">
              <ArrowUpRight size={16} strokeWidth={1.8} />
            </span>
          </div>
          <div className="serif relative mt-4 whitespace-nowrap text-[32px] leading-[0.95] sm:text-[40px]">
            <Amount value={s.cur.expense} animate />
          </div>
          <div className="relative mt-3 flex flex-wrap items-center gap-1.5 text-[13px]">
            {Number.isFinite(trend('expense')) ? (
              <>
                {/* Dépenses en hausse : rouge ; en baisse : vert */}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[15px] font-bold leading-none ${
                    trend('expense') <= 0 ? 'bg-success/15 text-success' : 'bg-error/15 text-error'
                  }`}
                >
                  {trend('expense') > 0 ? <ArrowUpRight size={15} strokeWidth={2.5} /> : <ArrowDownRight size={15} strokeWidth={2.5} />}
                  {pct(trend('expense'))}
                </span>
                <span className="text-fg-muted">{period.vs}</span>
              </>
            ) : (
              <span className="text-fg-muted">{period.label}</span>
            )}
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            {s.rangeCats.slice(0, 3).map((c) => (
              <div key={c.id} className="chip !py-1 !text-xs">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                <span>{c.name}</span>
                <span className="num font-semibold text-fg">
                  <Amount value={c.value} animate />
                </span>
              </div>
            ))}
          </div>
        </div>
        <BourseCard hidden={hidePrivate} action={eyeButton} className="col-span-2 sm:col-span-3" />
        <KpiCard
          className="sm:col-span-2"
          label="Solde total"
          value={s.balance}
          icon={Wallet}
          tone="accent"
          hint={s.accs.map((a) => a.name).join(' · ')}
          hidden={hidePrivate}
          action={eyeButton}
        />
        {/* Le cash flow (revenus − dépenses) révèle les revenus : masqué avec eux */}
        <KpiCard
          className="sm:col-span-2"
          label="Cash flow"
          value={s.cur.net}
          icon={Scale}
          tone="warning"
          trend={hidePrivate ? NaN : trend('net')}
          trendLabel={period.vs}
          hint={period.label}
          hidden={hidePrivate}
          action={eyeButton}
          delay={60}
        />
        <KpiCard
          label="Revenus"
          value={s.cur.income}
          icon={ArrowDownLeft}
          tone="success"
          trend={hidePrivate ? NaN : trend('income')}
          trendLabel={period.vs}
          hint={period.label}
          hidden={hidePrivate}
          action={eyeButton}
          delay={120}
          className="col-span-2"
        />
      </div>

      {/* Où part chaque revenu : flux animé, des sources aux destinations */}
      <IncomeFlow transactions={transactions} categories={categories} range={r} label={period.label} hidden={hidePrivate} action={eyeButton} />

      {/* Dépenses quotidiennes : sous le flux des revenus */}
      <DailySpending daily={s.daily} transactions={transactions} categories={categories} label={chartLabel} />

      {/* Une barre par mois : dépenses, épargne, revenus et investissements */}
      <PeriodBars transactions={transactions} range={r} label={period.label} hidden={hidePrivate} />

      <Card
        title="Évolution du solde"
        subtitle={
          <span>
            {/* Variation du solde = cash flow : masquée avec les montants privés */}
            {hidePrivate ? (
              <span>••••••</span>
            ) : (
              <span className={s.delta >= 0 ? 'text-success' : 'text-error'}>{signedMoney(s.delta)}</span>
            )}{' '}
            · {chartLabel}
          </span>
        }
      >
        <div className="-mt-1 mb-4">
          <SeriesToggle visible={visible} onToggle={toggleSeries} totals={s.totals} masked={hidePrivate ? PRIVATE_SERIES : []} />
        </div>
        <BalanceChart data={s.series} visible={visible} masked={hidePrivate ? PRIVATE_SERIES : []} height={300} />
      </Card>

      <Card
        title="Opérations récentes"
        action={<button onClick={() => navigate('transactions')} className="btn-ghost !py-1.5 text-xs">Tout voir</button>}
      >
        <TransactionList transactions={s.recent} onSelect={onEdit} />
      </Card>

      <Card title="Top catégories" subtitle={`Dépenses · ${period.label}`}>
        <CategoryDonut data={s.rangeCats} showLegend={false} height={200} limit={5} />
        <ul className="mt-5 flex flex-col gap-1">
          {s.rangeCats.slice(0, 5).map((c) => (
            <li key={c.id} className="rounded-lg px-2 py-1.5 text-sm transition-colors duration-300 hover:bg-fg/10">
              <div className="flex items-center gap-3">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
                <span className="min-w-0 flex-1 truncate text-fg">{c.name}</span>
                <span className="serif text-[15px]"><Amount value={c.value} animate /></span>
                <span className="num w-11 shrink-0 text-right text-xs font-medium text-fg-muted">
                  {(c.share * 100).toFixed(c.share < 0.1 ? 1 : 0)} %
                </span>
              </div>
              <div className="ml-5 mt-1.5 h-1 overflow-hidden rounded-full bg-fg/10">
                <div
                  className="h-full rounded-full transition-[width] duration-700 ease-out"
                  style={{ width: `${c.share * 100}%`, background: c.color, opacity: 0.85 }}
                />
              </div>
            </li>
          ))}
        </ul>
      </Card>


      {/* Budgets : tout en bas */}
      <Card
        title="Budgets"
        subtitle="Ce mois-ci"
        action={<button onClick={() => navigate('budgets')} className="btn-ghost !py-1.5 text-xs">Gérer</button>}
      >
        <div className="flex flex-col gap-2">
          {topBudgets.length ? (
            topBudgets.map((b) => (
              <BudgetBar key={b.id} compact category={categoryById(b.categoryId, 'expense')} spent={b.spent} amount={Number(b.amount)} onClick={() => navigate('budgets')} />
            ))
          ) : (
            <p className="py-8 text-center text-sm text-fg-muted">Aucun budget défini.</p>
          )}
        </div>
      </Card>
    </div>
  );
}
