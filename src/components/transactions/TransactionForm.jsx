import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Landmark, Plus, Trash2, X } from 'lucide-react';
import Modal from '../ui/Modal';
import Segmented from '../ui/Segmented';
import CategoryIcon from '../ui/CategoryIcon';
import { useFinance } from '../../context/FinanceContext';
import { todayISO } from '../../utils/format';
import { getConfig } from '../../config';
import { buildCategory } from '../../utils/categoryStyle';
import { armCash, ringRegister } from '../../utils/cashRegister';
import { uid } from '../../services/sheetService';
import { CARATS, investedOf, isValued, valuationOf, valueOf } from '../../utils/wealth';
import NameCombo from './NameCombo';
import StockCheck from '../wealth/StockCheck';
import { findQuote, isStockNote, sharesIn, stockName } from '../../utils/bourse';
import { rememberInvestmentName, useInvestmentNames } from '../../hooks/useInvestmentNames';
import { NATURES, guessNature, investmentAsset, investmentNote, isInvestmentCategory, linkedAsset, natureOf, parseInvestmentNote } from '../../utils/investments';

const TYPES = [
  { value: 'expense', label: 'Dépense' },
  { value: 'income', label: 'Revenu' },
  { value: 'transfer', label: 'Transfert' },
];

const blank = (accounts) => ({
  type: 'expense',
  amount: '',
  date: todayISO(),
  categoryId: '',
  accountId: accounts[0]?.id ?? '',
  toAccountId: accounts[1]?.id ?? '',
  note: '',
});

// Volet « investissement » d'une dépense : crée / met à jour un actif du patrimoine relié
const blankInv = { on: false, nature: 'terrain', name: '', quantity: '', real: '', carat: '24' };
const invFromAsset = (a) => ({
  on: true,
  nature: natureOf(a),
  name: a.name ?? '',
  quantity: a.quantity ? String(a.quantity) : '',
  real: isValued(a) ? String(Math.round(valueOf(a) * 100) / 100) : '',
  carat: String(a.symbol || 24),
});

/** Formulaire d'ajout / édition rapide (modal). `initial` = transaction existante ou null. */
export default function TransactionForm({ open, onClose, initial, preset = null }) {
  const { categories, accounts, tx, categoriesApi, assets, valuationsApi, investApi, bourse } = useFinance();
  const [inv, setInv] = useState(blankInv);
  const setI = (k) => (v) => setInv((i) => ({ ...i, [k]: v?.target ? v.target.value : v }));
  const linked = initial ? linkedAsset(assets, initial.id) : undefined;
  const [form, setForm] = useState(() => blank(accounts));
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [newCat, setNewCat] = useState(null); // null = fermé, sinon nom en cours de saisie

  // Réinitialise uniquement à l'ouverture : une synchro en arrière-plan (refresh) recrée
  // `accounts` / `initial` et ne doit pas effacer la saisie en cours.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) {
      const investCatId = preset?.invest ? categories.find((c) => c.type === 'expense' && isInvestmentCategory(c))?.id ?? '' : '';
      setForm(initial ? { ...blank(accounts), ...initial, amount: String(initial.amount) } : { ...blank(accounts), categoryId: investCatId });
      setErr('');
      setNewCat(null);
      const asset = initial ? linkedAsset(assets, initial.id) : undefined;
      const cat = initial ? categories.find((c) => c.id === initial.categoryId && c.type === initial.type) : null;
      const parsed = initial ? parseInvestmentNote(initial.note) : null;
      setInv(
        asset
          ? invFromAsset(asset)
          : parsed
            ? { ...blankInv, on: true, ...parsed }
            : {
              ...blankInv,
              on: Boolean(preset?.invest || (initial?.type === 'expense' && isInvestmentCategory(cat))),
              ...(initial && isStockNote(initial.note, bourse.quotes)
                ? { nature: 'actions', name: findQuote(initial.note, bourse.quotes)?.name ?? (stockName(initial.note) || initial.note), quantity: String(sharesIn(initial.note) || '') }
                : { nature: guessNature(`${initial?.note ?? ''} ${cat?.name ?? ''}`), name: initial?.note && initial.note !== cat?.name ? initial.note : '' }),
            },
      );
    }
    wasOpen.current = open;
  }, [open, initial, accounts, assets, categories, preset]);

  // Comptes chargés après l'ouverture : compléter sans toucher au reste
  useEffect(() => {
    if (!open || !accounts.length) return;
    setForm((f) =>
      f.accountId && f.toAccountId
        ? f
        : { ...f, accountId: f.accountId || accounts[0]?.id || '', toAccountId: f.toAccountId || accounts[1]?.id || '' }
    );
  }, [open, accounts]);

  const cats = useMemo(() => categories.filter((c) => c.type === form.type), [categories, form.type]);
  const investCat = cats.find(isInvestmentCategory);
  const investing = form.type === 'expense' && inv.on;
  const nature = NATURES.find((x) => x.id === inv.nature) ?? NATURES[0];
  // Noms d'investissements déjà saisis (patrimoine, opérations, historique), en liste déroulante
  const knownNames = useInvestmentNames(inv.on && inv.nature === 'actions');

  // Activer l'investissement range l'opération dans la catégorie Investissement
  const toggleInvest = () => {
    const on = !inv.on;
    if (on && investCat && !isInvestmentCategory(cats.find((c) => c.id === form.categoryId))) {
      setForm((f) => ({ ...f, categoryId: investCat.id }));
    }
    setInv((i) => ({ ...i, on }));
  };

  /** Actif du patrimoine : créé, mis à jour ou retiré selon le volet investissement. */
  async function syncInvestment(txId, row) {
    const previous = linkedAsset(assets, txId);
    if (!investing || row.type !== 'expense') {
      if (!previous) return;
      if (!window.confirm(`Retirer aussi « ${previous.name} » du patrimoine ?`)) return;
      await removeAsset(previous);
      return;
    }
    const asset = investmentAsset({
      txId,
      nature: inv.nature,
      name: inv.name,
      amount: row.amount,
      quantity: inv.quantity,
      real: inv.real,
      carat: inv.carat,
      date: row.date,
      previous,
    });
    await investApi.save(asset);
    // Historique : prix d'achat à la date d'achat, puis valorisation réelle du jour si saisie
    await valuationsApi.add({ id: `${asset.id}-${row.date}`, assetId: asset.id, date: row.date, value: investedOf(asset) });
    if (isValued(asset)) await valuationsApi.add(valuationOf(asset));
  }

  const removeAsset = (asset) => investApi.remove(asset);

  // Nouvelle catégorie saisie à la main : enregistrée dans la feuille Categories, puis sélectionnée
  async function addCategory() {
    const name = (newCat ?? '').trim();
    if (!name) return;
    const cat = buildCategory(name, form.type, categories);
    if (!cat.id) return setErr('Nom de catégorie invalide.');
    const existing = cats.find((c) => c.id === cat.id || c.name.toLowerCase() === cat.name.toLowerCase());
    try {
      if (!existing) await categoriesApi.add(cat);
      setForm((f) => ({ ...f, categoryId: existing ? existing.id : cat.id }));
      setNewCat(null);
      setErr('');
    } catch (e) {
      setErr(e.message);
    }
  }
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v?.target ? v.target.value : v }));

  async function submit(e) {
    e.preventDefault();
    const amount = Number(String(form.amount).replace(',', '.'));
    if (!(amount > 0)) return setErr('Montant invalide.');
    let categoryId = form.categoryId;
    if (investing && !categoryId) {
      // Pas encore de catégorie Investissement : elle est créée
      if (investCat) categoryId = investCat.id;
      else {
        const cat = buildCategory('Investissement', 'expense', categories);
        try {
          await categoriesApi.add(cat);
        } catch (e2) {
          return setErr(e2.message);
        }
        categoryId = cat.id;
      }
    }
    if (form.type !== 'transfer' && !categoryId) return setErr('Choisissez une catégorie.');
    if (form.type === 'transfer' && form.accountId === form.toAccountId) return setErr('Comptes source et destination identiques.');

    const row = {
      type: form.type,
      amount,
      date: form.date,
      categoryId: form.type === 'transfer' ? '' : categoryId,
      accountId: form.accountId,
      toAccountId: form.type === 'transfer' ? form.toAccountId : '',
      // Note vide : reprend le nom de la catégorie
      // Investissement : la note porte la mention et le détail, lisibles dans le Google Sheet ;
      // sinon, note vide = nom de la catégorie
      note:
        form.type === 'expense' && investing
          ? investmentNote({ nature: inv.nature, name: inv.name, quantity: inv.quantity, real: inv.real })
          : form.note.trim() || (form.type === 'transfer' ? '' : cats.find((c) => c.id === categoryId)?.name ?? ''),
    };
    setSaving(true);
    // Caisse ancienne : audio débloqué pendant le geste, montants armés pour défiler
    armCash();
    try {
      const txId = initial?.id ?? uid();
      if (initial) await tx.update(txId, row);
      else await tx.add({ id: txId, ...row });
      await syncInvestment(txId, row);
      if (investing) rememberInvestmentName(inv.name, inv.nature);
      ringRegister();
      onClose();
    } catch (e2) {
      setErr(e2.message);
    } finally {
      setSaving(false);
    }
  }

  async function del() {
    const msg = linked
      ? `Supprimer définitivement cette opération et « ${linked.name} » du patrimoine ?`
      : 'Supprimer définitivement cette opération ?';
    if (!window.confirm(msg)) return;
    setSaving(true);
    try {
      await tx.remove(initial.id);
      if (linked) await removeAsset(linked);
      onClose();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  const accent = form.type === 'income' ? 'text-success' : form.type === 'expense' ? 'text-error' : 'text-fg-muted';

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Modifier l'opération" : 'Nouvelle opération'}>
      <form onSubmit={submit} className="flex flex-col gap-5">
        {/* Validation en haut de la fenêtre de saisie */}
        <div className="flex gap-2">
          {initial && (
            <button type="button" onClick={del} disabled={saving} className="btn-ghost !text-error" aria-label="Supprimer">
              <Trash2 size={16} />
            </button>
          )}
          <button type="submit" disabled={saving} className="btn water-glow flex-1 !py-3">
            <Check size={16} /> {initial ? 'Enregistrer' : 'Ajouter'}
          </button>
        </div>

        {err && <p className="text-sm text-error">{err}</p>}

        <div className="flex justify-center">
          <Segmented options={TYPES} value={form.type} onChange={(v) => setForm((f) => ({ ...f, type: v, categoryId: '' }))} />
        </div>

        <div className="flex items-baseline justify-center gap-2 py-2">
          <input
            autoFocus
            inputMode="decimal"
            placeholder="0"
            value={form.amount}
            onChange={set('amount')}
            className={`serif w-full bg-transparent text-center text-6xl outline-none placeholder:text-fg-muted ${accent}`}
          />
          <span className="text-lg font-medium text-fg-muted">{getConfig().currency}</span>
        </div>

        {form.type !== 'transfer' ? (
          <div>
            <span className="label mb-2 block">Catégorie</span>
            <div className="grid grid-cols-3 gap-2 min-[400px]:grid-cols-4">
              {cats.map((c) => {
                const active = form.categoryId === c.id;
                return (
                  <button
                    type="button"
                    key={c.id}
                    onClick={() => setForm((f) => ({ ...f, categoryId: c.id }))}
                    className={`flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-[11px] font-medium leading-tight tracking-[-0.035em] transition ${
                      active ? 'bg-fg/10 ring-2 ring-accent' : 'hover:bg-fg/10'
                    }`}
                  >
                    <CategoryIcon icon={c.icon} color={c.color} size={38} />
                    <span className="w-full hyphens-auto break-words text-center">{c.name}</span>
                  </button>
                );
              })}
              {newCat === null && (
                <button
                  type="button"
                  onClick={() => setNewCat('')}
                  className="flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-0.5 py-2 text-[11px] font-medium leading-tight tracking-[-0.035em] text-fg-muted transition hover:bg-fg/10"
                >
                  <span className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-xl border border-dashed border-fg-muted">
                    <Plus size={16} />
                  </span>
                  <span className="w-full text-center">Nouvelle</span>
                </button>
              )}
            </div>
            {newCat !== null && (
              <div className="mt-3 flex items-center gap-2">
                <input
                  autoFocus
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCategory();
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      setNewCat(null);
                    }
                  }}
                  placeholder={form.type === 'income' ? 'Nouvelle catégorie de revenu' : 'Nouvelle catégorie de dépense'}
                  aria-label="Nom de la nouvelle catégorie"
                  maxLength={40}
                  className="input min-w-0 flex-1"
                />
                <button type="button" onClick={addCategory} disabled={!newCat.trim()} className="btn-primary h-11 shrink-0">
                  <Check size={16} /> Créer
                </button>
                <button type="button" onClick={() => setNewCat(null)} className="btn-ghost h-11 w-11 shrink-0 !p-0" aria-label="Annuler">
                  <X size={16} />
                </button>
              </div>
            )}
          </div>
        ) : null}

        {form.type === 'expense' && (
          <div className={`rounded-2xl border p-3 transition ${investing ? 'border-accent bg-accent/10' : 'border-line'}`}>
            <button type="button" onClick={toggleInvest} aria-pressed={investing} className="flex w-full items-center gap-3 text-left">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent">
                <Landmark size={17} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium">C'est un investissement</span>
                <span className="block text-[12px] text-fg-muted">Terrain, immeuble, or, actions : suivi dans Patrimoine</span>
              </span>
              <span className={`relative h-6 w-10 shrink-0 rounded-full transition ${investing ? 'bg-accent' : 'bg-fg/20'}`}>
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${investing ? 'left-[18px]' : 'left-0.5'}`} />
              </span>
            </button>

            {investing && (
              <div className="mt-4 flex flex-col gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {NATURES.map((x) => (
                    <button
                      type="button"
                      key={x.id}
                      onClick={() => setI('nature')(x.id)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                        inv.nature === x.id ? 'bg-accent text-on-accent' : 'bg-fg/10 text-fg-muted hover:text-fg'
                      }`}
                    >
                      {x.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
                  <NameCombo
                    value={inv.name}
                    onChange={setI('name')}
                    options={knownNames}
                    onPick={(o) =>
                      setInv((i) => ({ ...i, name: o.name, nature: o.nature || i.nature, carat: o.nature === 'or' && o.symbol ? String(o.symbol) : i.carat }))
                    }
                  />
                  {nature.kind === 'stock' && (
                    <StockCheck name={inv.name} quantity={Number(String(inv.quantity).replace(/\s/g, '').replace(',', '.')) || 0} cost={Number(String(form.amount).replace(/\s/g, '').replace(',', '.')) || 0} className="min-[420px]:col-span-2" />
                  )}
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className="label">{nature.kind === 'gold' ? 'Poids (g)' : nature.kind === 'stock' ? 'Nombre de titres' : 'Surface (m²)'}</span>
                    <input inputMode="decimal" value={inv.quantity} onChange={setI('quantity')} placeholder="Facultatif" className="input" />
                  </label>
                  <label className="flex min-w-0 flex-col gap-1.5">
                    <span className="label">Valorisation réelle ({getConfig().currency})</span>
                    <input inputMode="decimal" value={inv.real} onChange={setI('real')} placeholder="= prix d'achat" className="input" />
                  </label>
                  {nature.kind === 'gold' && (
                    <div className="flex gap-1.5 min-[420px]:col-span-2">
                      {CARATS.map((c) => (
                        <button
                          type="button"
                          key={c}
                          onClick={() => setI('carat')(String(c))}
                          className={`flex-1 rounded-xl py-2 text-sm font-semibold transition ${
                            inv.carat === String(c) ? 'bg-accent text-on-accent' : 'bg-fg/10 text-fg-muted hover:text-fg'
                          }`}
                        >
                          {c} k
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <p className="text-[12px] text-fg-muted">
                  Valorisé à son prix d'achat tant qu'aucune valorisation réelle n'est saisie. Modifiable ensuite dans Patrimoine › Investissements.
                </p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="label">Date</span>
            <input type="date" value={form.date} onChange={set('date')} className="input" required />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="label">{form.type === 'transfer' ? 'Depuis' : 'Compte'}</span>
            <select value={form.accountId} onChange={set('accountId')} className="input">
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          {form.type === 'transfer' && (
            <label className="flex min-w-0 flex-col gap-1.5 min-[420px]:col-span-2">
              <span className="label">Vers</span>
              <select value={form.toAccountId} onChange={set('toAccountId')} className="input">
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!investing && (
          <label className="flex flex-col gap-1.5">
            <span className="label">Note</span>
            <input value={form.note} onChange={set('note')} placeholder="Facultatif" className="input" />
          </label>
        )}

      </form>
    </Modal>
  );
}
