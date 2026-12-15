import { useMemo, useState } from 'react';
import { Building2, Check, CircleDollarSign, Coins, LandPlot, Landmark, Link2, Pencil, Plus, ReceiptText, X } from 'lucide-react';
import Amount from '../ui/Amount';
import Card from '../ui/Card';
import { useFinance } from '../../context/FinanceContext';
import { getConfig } from '../../config';
import { money } from '../../utils/format';
import { investedOf, isValued, valuationOf, valueOf } from '../../utils/wealth';
import { NATURES, isInvestmentCategory, linkedAsset, natureOf, txIdOf } from '../../utils/investments';
import { GainPill } from './RealEstate';
import InvestTimeline, { investColor } from './InvestTimeline';

const ICONS = { terrain: LandPlot, immeuble: Building2, or: Coins, actions: CircleDollarSign };
const parse = (v) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
const day = (iso) =>
  iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

/** Valorisation réelle modifiable sur place (montant total ; ramené à l'unité pour l'or et les actions). */
function Valuation({ a, hidden }) {
  const { assetsApi, valuationsApi } = useFinance();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const unit = a.kind === 'property' ? 1 : Number(a.quantity) || 1;

  async function save(total) {
    setBusy(true);
    try {
      const price = total > 0 ? Math.round((total / unit) * 10000) / 10000 : '';
      const next = { ...a, price, updatedAt: new Date().toISOString() };
      await assetsApi.update(a.id, { price, updatedAt: next.updatedAt });
      await valuationsApi.add(valuationOf(next));
      setEditing(false);
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <form
        className="flex items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          save(parse(value));
        }}
      >
        <input
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={String(Math.round(valueOf(a)))}
          aria-label={`Valorisation réelle de ${a.name} (${getConfig().currency})`}
          className="input !w-32 !py-1.5 text-right text-sm"
        />
        <button type="submit" disabled={busy} className="btn-primary h-9 w-9 !p-0" aria-label="Enregistrer la valorisation">
          <Check size={15} />
        </button>
        <button type="button" onClick={() => setEditing(false)} className="btn-ghost h-9 w-9 !p-0" aria-label="Annuler">
          <X size={15} />
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Amount value={valueOf(a)} hidden={hidden} animate className="serif text-[18px]" />
      <div className="flex items-center gap-1">
        {isValued(a) ? (
          <GainPill value={valueOf(a) - investedOf(a)} ratio={investedOf(a) ? valueOf(a) / investedOf(a) - 1 : 0} hidden={hidden} />
        ) : (
          <span className="chip !text-[10.5px]">Prix d'achat</span>
        )}
        <button
          type="button"
          onClick={() => {
            setValue(isValued(a) ? String(Math.round(valueOf(a) * 100) / 100) : '');
            setEditing(true);
          }}
          className="btn-ghost h-7 !px-2 text-[11px]"
        >
          <Pencil size={12} /> Valoriser
        </button>
        {isValued(a) && (
          <button type="button" onClick={() => save(0)} disabled={busy} className="btn-ghost h-7 !px-2 text-[11px]" title="Revenir au prix d'achat">
            <X size={12} />
          </button>
        )}
      </div>
    </div>
  );
}

/** Investissements : chaque achat sur une ligne de temps, valorisé au prix d'achat ou à sa valeur réelle. */
export default function Investments({ hidden, onAddInvestment, onEditTx, onEditAsset }) {
  const { assets, transactions, categoryById } = useFinance();

  const items = useMemo(
    () => [...assets].filter((a) => NATURES.some((x) => x.kind === a.kind)).sort((x, y) => String(y.date).localeCompare(String(x.date))),
    [assets],
  );
  const txById = useMemo(() => new Map(transactions.map((t) => [t.id, t])), [transactions]);
  // Dépenses rangées en Investissement mais pas encore suivies dans le patrimoine
  const unlinked = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'expense' && isInvestmentCategory(categoryById(t.categoryId, 'expense')) && !linkedAsset(assets, t.id))
        .sort((x, y) => y.date.localeCompare(x.date)),
    [transactions, assets, categoryById],
  );

  // Frise : tout ce qui a été saisi, biens suivis comme opérations pas encore rattachées
  const timeline = useMemo(
    () => [
      ...items,
      ...unlinked.map((t) => ({
        id: `tx-${t.id}`,
        name: t.note || categoryById(t.categoryId, 'expense')?.name || 'Investissement',
        date: t.date,
        kind: 'property',
        cost: Number(t.amount) || 0,
        price: '',
      })),
    ],
    [items, unlinked, categoryById],
  );

  const invested = items.reduce((s, a) => s + investedOf(a), 0);
  const value = items.reduce((s, a) => s + valueOf(a), 0);
  const valued = items.filter(isValued).length;

  const years = [];
  for (const a of items) {
    const y = String(a.date || '').slice(0, 4) || '—';
    if (years.at(-1)?.year !== y) years.push({ year: y, items: [] });
    years.at(-1).items.push(a);
  }

  return (
    <div className="flex flex-col gap-5">
      <InvestTimeline items={timeline} hidden={hidden} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="glass animate-fade-up col-span-2 p-5 sm:p-6">
          <p className="label">Valeur des investissements</p>
          <Amount value={value} hidden={hidden} animate className="serif mt-2 block text-[36px] leading-none sm:text-[44px]" />
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
            {valued > 0 && <GainPill value={value - invested} ratio={invested ? value / invested - 1 : 0} hidden={hidden} />}
            <span>
              {valued} sur {items.length} valorisé{valued > 1 ? 's' : ''} à leur valeur réelle
            </span>
          </div>
        </div>
        <div className="glass animate-fade-up p-5">
          <p className="label">Total investi</p>
          <Amount value={invested} hidden={hidden} animate className="serif mt-2 block text-[22px]" />
          <p className="mt-1 text-[12px] text-fg-muted">Prix d'achat cumulés</p>
        </div>
        <button type="button" onClick={onAddInvestment} className="glass glass-hover animate-fade-up flex flex-col items-start justify-between gap-3 p-5 text-left">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-accent/15 text-accent">
            <Plus size={18} />
          </span>
          <span>
            <span className="block text-[14px] font-semibold">Nouvel investissement</span>
            <span className="block text-[12px] text-fg-muted">Saisi comme une dépense</span>
          </span>
        </button>
      </div>

      {unlinked.length > 0 && (
        <Card title="À suivre dans le patrimoine" subtitle="Dépenses d'investissement pas encore valorisées">
          <ul className="flex flex-col gap-1">
            {unlinked.map((t) => (
              <li key={t.id} id={`inv-row-tx-${t.id}`} className="scroll-mt-24">
                <button type="button" onClick={() => onEditTx(t)} className="flex w-full items-center gap-3 rounded-xl px-2 py-2.5 text-left transition hover:bg-fg/10">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-fg/10 text-fg-muted">
                    <ReceiptText size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-medium">{t.note || categoryById(t.categoryId, 'expense')?.name}</span>
                    <span className="block text-[12px] text-fg-muted">{day(t.date)}</span>
                  </span>
                  <Amount value={Number(t.amount)} hidden={hidden} className="text-[14px] font-medium" />
                  <span className="hidden items-center gap-1 text-[12px] font-medium text-accent sm:inline-flex">
                    <Link2 size={13} /> Suivre
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Ligne de temps" subtitle="Chaque achat, du plus récent au plus ancien">
        {items.length ? (
          <div className="flex flex-col gap-6">
            {years.map(({ year, items: list }) => (
              <section key={year}>
                <p className="label mb-3">{year}</p>
                <ol className="relative ml-[19px] border-l border-line">
                  {list.map((a) => {
                    const Icon = ICONS[natureOf(a)] ?? Landmark;
                    const tx = txById.get(txIdOf(a));
                    return (
                      <li key={a.id} id={`inv-row-${a.id}`} className="relative scroll-mt-24 -ml-[20px] flex flex-wrap items-start gap-x-3 gap-y-2 pb-5 pl-0 last:pb-0">
                        <span className="relative z-[1] grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white shadow-soft" style={{ background: investColor(a.name) }}>
                          <Icon size={18} />
                        </span>
                        <div className="min-w-0 flex-1 basis-40">
                          <p className="text-[12px] text-fg-muted">{day(a.date)}</p>
                          <p className="truncate text-[15px] font-semibold" style={{ color: investColor(a.name) }}>{a.name}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-fg-muted">
                            <span>{NATURES.find((x) => x.id === natureOf(a))?.label}</span>
                            <span>
                              Investi <span className="font-medium text-fg">{hidden ? '••••' : money(investedOf(a))}</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => (tx ? onEditTx(tx) : onEditAsset(a))}
                              className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                            >
                              {tx ? <ReceiptText size={12} /> : <Pencil size={12} />}
                              {tx ? 'Opération' : 'Modifier'}
                            </button>
                          </p>
                        </div>
                        <Valuation a={a} hidden={hidden} />
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 py-10 text-center text-fg-muted">
            <Landmark size={26} strokeWidth={1.5} />
            <p className="max-w-xs text-[13px]">Un terrain, un immeuble, de l'or, des actions : saisissez l'achat comme une dépense, il apparaîtra ici.</p>
            <button type="button" onClick={onAddInvestment} className="btn-ghost text-xs">
              <Plus size={14} /> Nouvel investissement
            </button>
          </div>
        )}
      </Card>
    </div>
  );
}
