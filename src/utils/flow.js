/** Flux d'argent d'une période : des sources de revenus jusqu'aux dépenses, aux investissements et à l'épargne. */
import { byCategoryRange, totalsBetween } from './stats';
import { categorySlug } from './categoryStyle';

/** Destinations, dans l'ordre de gauche à droite. La famille d'une dépense se déduit du nom de sa catégorie. */
export const FAMILIES = [
  { id: 'home', label: 'Logement', icon: 'House', match: /villa|appart|maison|loyer|frais-de-service|logement|electro|facture|internet/ },
  { id: 'daily', label: 'Vie courante', icon: 'ShoppingBasket' },
  { id: 'family', label: 'Famille et santé', icon: 'GraduationCap', match: /educ|ecole|enfant|sante|medecin|pharma|bien-etre|beaute|vetement|cadeau/ },
  { id: 'outing', label: 'Trajets et loisirs', icon: 'Plane', match: /voyage|loisir|cinema|cafe|restau|deplacement|transport|carburant|essence/ },
  { id: 'invest', label: 'Investissements', icon: 'TrendingUp' },
  { id: 'saving', label: 'Épargne gardée', icon: 'PiggyBank' },
];
const familyOf = (cat) => {
  const slug = categorySlug(String(cat.name || cat.id || ''));
  return FAMILIES.find((f) => f.match?.test(slug))?.id ?? 'daily';
};

/** Garde les `max` premières lignes ; la suite est réunie dans « Autres ». */
function fold(list, max, rest) {
  if (list.length <= max) return list;
  const tail = list.slice(max - 1);
  return [...list.slice(0, max - 1), { ...rest, value: tail.reduce((s, c) => s + c.value, 0) }];
}

/**
 * { sources, targets, total, income, expense, invested, net } ; la somme des sources égale celle des destinations.
 *  - sorties supérieures aux revenus : la différence vient d'une source « Réserves » ;
 *  - `hidden` : une seule source, sans montant, et pas d'épargne (sa largeur trahirait les revenus).
 */
export function moneyFlow(transactions, categories, from, to, { maxTargets = 12, hidden = false } = {}) {
  const { income, expense, invested, net } = totalsBetween(transactions, from, to);
  const order = (id) => FAMILIES.findIndex((f) => f.id === id);
  const spending = fold(
    byCategoryRange(transactions, categories, from, to).filter((c) => c.value > 0),
    maxTargets,
    { id: 'flow-rest', name: 'Autres', icon: 'Ellipsis' },
  ).map((c) => ({ ...c, family: c.id === 'flow-rest' ? 'daily' : familyOf(c) }));
  const targets = spending.sort((a, b) => order(a.family) - order(b.family) || b.value - a.value);
  if (invested > 0) targets.push({ id: 'flow-invest', name: 'Investissements', icon: 'TrendingUp', family: 'invest', value: invested });
  const kept = income - expense - invested;
  if (!hidden && kept > 0) targets.push({ id: 'flow-saving', name: 'Épargne gardée', icon: 'PiggyBank', family: 'saving', value: kept, secret: true });

  let sources;
  if (hidden) sources = [{ id: 'flow-income', name: 'Revenus', icon: 'Briefcase', value: expense + invested, secret: true }];
  else {
    sources = fold(byCategoryRange(transactions, categories, from, to, 'income').filter((c) => c.value > 0), 4, { id: 'flow-other-income', name: 'Autres sources', icon: 'HandCoins' });
    if (kept < 0) sources = [...sources, { id: 'flow-reserve', name: 'Réserves', icon: 'Wallet', value: -kept }];
  }
  return { sources, targets, total: targets.reduce((s, t) => s + t.value, 0), income, expense, invested, net };
}
