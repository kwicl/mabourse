/**
 * Investissements : une dépense (achat d'un terrain, d'un immeuble, d'or, d'actions) reliée à un
 * bien du patrimoine (onglet Patrimoine du Google Sheet). Le lien ne demande aucune colonne en plus :
 * l'actif d'une opération a pour id `inv-<id de l'opération>`.
 * Valeur de l'actif : la valorisation réelle si elle est saisie, sinon le prix d'achat (voir wealth.js).
 */
import { categorySlug } from './categoryStyle';

export const NATURES = [
  { id: 'terrain', label: 'Terrain', kind: 'property', subtype: 'terrain' },
  { id: 'immeuble', label: 'Immeuble / appart.', kind: 'property', subtype: 'appartement' },
  { id: 'or', label: 'Or', kind: 'gold', subtype: 'lingot' },
  { id: 'actions', label: 'Actions', kind: 'stock', subtype: 'action' },
];

const n = (v) => Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')) || 0;

export const assetIdFor = (txId) => `inv-${txId}`;
export const txIdOf = (asset) => (String(asset?.id ?? '').startsWith('inv-') ? String(asset.id).slice(4) : null);

/** Nature d'un actif existant. */
export function natureOf(asset) {
  if (asset.kind === 'gold') return 'or';
  if (asset.kind === 'stock') return 'actions';
  return asset.subtype === 'terrain' ? 'terrain' : 'immeuble';
}

/** Nature devinée d'après la catégorie ou la note (« LOT SAHEL » -> terrain). */
export function guessNature(text) {
  const s = categorySlug(String(text ?? ''));
  if (/\bor\b|lingot|bijou|gold/.test(s)) return 'or';
  if (/action|bourse|stock|etf|opcvm/.test(s)) return 'actions';
  if (/appart|immeuble|villa|maison/.test(s)) return 'immeuble';
  return 'terrain';
}

export const isInvestmentCategory = (cat) => /invest/.test(categorySlug(String(cat?.name ?? cat?.id ?? '')));

/** Actif relié à une opération, s'il existe. */
export const linkedAsset = (assets, txId) => (txId ? assets.find((a) => a.id === assetIdFor(txId)) : undefined);

/**
 * Ligne Patrimoine d'un investissement.
 * `quantity` : surface (m²) pour l'immobilier, grammes pour l'or, nombre de titres pour les actions.
 * Or / actions : prix d'achat et valorisation ramenés à l'unité (convention de wealth.js).
 */
export function investmentAsset({ txId, nature, name, amount, quantity, real, carat, date, previous }) {
  const nat = NATURES.find((x) => x.id === nature) ?? NATURES[0];
  const total = n(amount);
  const value = n(real);
  const q = n(quantity);
  const unit = nat.kind === 'property' ? 1 : q > 0 ? q : 1;
  return {
    ...(previous ?? {}),
    id: assetIdFor(txId),
    kind: nat.kind,
    subtype: nat.subtype,
    name: String(name ?? '').trim() || nat.label,
    symbol: nat.kind === 'gold' ? String(carat || previous?.symbol || 24) : previous?.symbol ?? '',
    quantity: nat.kind === 'property' ? q || '' : unit,
    cost: Math.round((total / unit) * 10000) / 10000,
    price: value > 0 ? Math.round((value / unit) * 10000) / 10000 : '',
    date,
    loan: previous?.loan ?? 0,
    rent: previous?.rent ?? 0,
    charges: previous?.charges ?? 0,
    location: previous?.location ?? '',
    note: previous?.note ?? '',
    updatedAt: new Date().toISOString(),
  };
}
