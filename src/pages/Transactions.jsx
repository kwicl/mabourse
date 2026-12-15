import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import Card from '../components/ui/Card';
import Segmented from '../components/ui/Segmented';
import TransactionList from '../components/transactions/TransactionList';
import { useFinance } from '../context/FinanceContext';
import Amount from '../components/ui/Amount';
import PeriodPicker from '../components/PeriodPicker';
import { usePeriod } from '../hooks/usePeriod';

export default function Transactions({ onEdit }) {
  const { transactions, categories, accounts } = useFinance();
  // Période commune avec l'accueil (préréglages, Du / Au, frise)
  const { range } = usePeriod(transactions);
  const { from, to } = range;
  const [type, setType] = useState('all');
  const [cat, setCat] = useState('');
  const [acc, setAcc] = useState('');
  const [q, setQ] = useState('');

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return transactions
      .filter((t) => type === 'all' || t.type === type)
      .filter((t) => !cat || `${t.type}:${t.categoryId}` === cat)
      .filter((t) => !acc || t.accountId === acc || t.toAccountId === acc)
      .filter((t) => t.date >= from && t.date <= to)
      .filter((t) => !needle || String(t.note).toLowerCase().includes(needle))
      .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)));
  }, [transactions, type, cat, acc, from, to, q]);

  const totals = filtered.reduce(
    (s, t) => {
      if (t.type === 'income') s.income += Number(t.amount);
      if (t.type === 'expense' && !t.invest) s.expense += Number(t.amount);
      if (t.type === 'expense' && t.invest) s.invested += Number(t.amount);
      return s;
    },
    { income: 0, expense: 0, invested: 0 },
  );

  const hasFilters = type !== 'all' || cat || acc || q;
  const reset = () => {
    setType('all');
    setCat('');
    setAcc('');
    setQ('');
  };

  const [limit, setLimit] = useState(60);

  return (
    <div className="flex flex-col gap-5">
      <PeriodPicker />

      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Segmented
              value={type}
              onChange={setType}
              size="sm"
              options={[
                { value: 'all', label: 'Tout' },
                { value: 'expense', label: 'Dépenses' },
                { value: 'income', label: 'Revenus' },
                { value: 'transfer', label: 'Transferts' },
              ]}
            />
            <div className="relative w-full sm:w-64">
              <Search size={16} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-fg-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher une note" className="input !py-2.5 !pl-10" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="input !py-2.5">
              <option value="">Toutes catégories</option>
              {categories.map((c) => (
                <option key={`${c.type}:${c.id}`} value={`${c.type}:${c.id}`}>
                  {c.name}
                  {c.type === 'income' ? ' (revenu)' : ''}
                </option>
              ))}
            </select>
            <select value={acc} onChange={(e) => setAcc(e.target.value)} className="input !py-2.5">
              <option value="">Tous comptes</option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            <span className="text-fg-muted">{filtered.length} opérations</span>
            <span className="num text-success">+<Amount value={totals.income} /></span>
            <span className="num text-error">−<Amount value={totals.expense} /></span>
            {totals.invested > 0 && (
              <span className="num text-accent" title="Investissements : hors dépenses">
                Investi <Amount value={totals.invested} />
              </span>
            )}
            {hasFilters && (
              <button onClick={reset} className="btn-ghost ml-auto !py-1 text-xs">
                <X size={14} /> Réinitialiser
              </button>
            )}
          </div>
        </div>
      </Card>

      <Card>
        <TransactionList transactions={filtered.slice(0, limit)} onSelect={onEdit} empty="Aucune opération ne correspond aux filtres." />
        {filtered.length > limit && (
          <div className="mt-4 flex justify-center">
            <button onClick={() => setLimit((l) => l + 60)} className="btn-ghost text-sm">Afficher plus</button>
          </div>
        )}
      </Card>
    </div>
  );
}
