import { useCallback, useState } from 'react';
import { CloudOff, Loader2, Plus, RefreshCw } from 'lucide-react';
import Sidebar, { MobileNav, NAV } from './components/layout/Sidebar';
import { LogoMark } from './components/layout/Logo';
import TransactionForm from './components/transactions/TransactionForm';
import LockScreen from './components/LockScreen';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Budgets from './pages/Budgets';
import Stats from './pages/Stats';
import Settings from './pages/Settings';
import ThemesDemo from './pages/ThemesDemo';
import Wealth from './pages/Wealth';
import OriginModeToggle from './components/OriginModeToggle';
import SpentBanner from './components/SpentBanner';
import { useFinance } from './context/FinanceContext';
import { useHashRoute, navigate } from './hooks/useHashRoute';

const PAGES = { dashboard: Dashboard, transactions: Transactions, wealth: Wealth, budgets: Budgets, stats: Stats, settings: Settings, themes: ThemesDemo };

function greeting() {
  const h = new Date().getHours();
  return h < 18 ? 'Bonjour' : 'Bonsoir';
}

export default function App() {
  const route = useHashRoute();
  const { status, error, online, pending, remote } = useFinance();
  const [form, setForm] = useState({ open: false, initial: null });

  // `preset` : { invest: true } depuis Patrimoine › Investissements (un clic de bouton passe un événement, ignoré)
  const openAdd = useCallback((preset) => setForm({ open: true, initial: null, preset: preset?.invest ? preset : null }), []);
  const openEdit = useCallback((t) => setForm({ open: true, initial: t }), []);
  const close = useCallback(() => setForm((f) => ({ ...f, open: false })), []);

  const Page = PAGES[route] ?? Dashboard;
  const nav = route === 'themes' ? { label: 'Thèmes' } : NAV.find((n) => n.id === route) ?? NAV[0];
  const today = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

  if (status === 'locked') return <LockScreen />;

  return (
    <div className="flex min-h-screen">
      <Sidebar route={route} onAdd={openAdd} />

      <main className="mx-auto min-w-0 max-w-[1440px] flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-12 lg:pb-14 lg:pt-10">
        <header className="mb-7 flex items-end justify-between gap-4 lg:mb-10">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('settings')} className="lg:hidden" aria-label="Réglages">
              <LogoMark size={38} />
            </button>
            <div>
              <p className="flex flex-wrap items-center gap-2 text-[13px] text-fg">
                {route === 'dashboard' && greeting()}
                {/* Date sur fond accent : lisible sur la photo d'arrière-plan */}
                <span className="rounded-full bg-accent px-2.5 py-0.5 font-bold text-on-accent" style={{ fontFamily: 'Inter, sans-serif' }}>
                  <span className="inline-block first-letter:uppercase">{today}</span>
                </span>
              </p>
              <h1 className="serif mt-0.5 text-[30px] leading-tight sm:text-[40px]">{nav.label}</h1>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {remote && (!online || pending > 0) && (
              <span className="badge lg:hidden" role="status">
                {online ? <RefreshCw size={12} className="animate-spin" /> : <CloudOff size={12} />}
                {online ? `${pending} en attente` : pending ? `Hors ligne · ${pending}` : 'Hors ligne'}
              </span>
            )}
            <OriginModeToggle className="lg:hidden" />
            <button onClick={openAdd} className="btn water-glow hidden sm:inline-flex lg:hidden">
              <Plus size={16} /> Ajouter
            </button>
          </div>
        </header>

        {status === 'loading' && (
          <div className="flex h-[60vh] items-center justify-center text-fg-muted">
            <Loader2 className="animate-spin" />
          </div>
        )}
        {status === 'error' && (
          <div className="glass mx-auto max-w-md p-6 text-center">
            <p className="font-medium">Impossible de charger les données</p>
            <p className="mt-1 text-sm text-fg-muted">{error}</p>
            <button onClick={() => navigate('settings')} className="btn-primary mt-4">Vérifier les réglages</button>
          </div>
        )}
        {status === 'ready' && <Page key={route} onEdit={openEdit} onAdd={openAdd} />}
        {status === 'error' && route === 'settings' && <div className="mt-5"><Settings /></div>}
      </main>

      {status === 'ready' && <SpentBanner />}
      <MobileNav route={route} onAdd={openAdd} />
      <TransactionForm open={form.open} initial={form.initial} preset={form.preset} onClose={close} />
    </div>
  );
}
