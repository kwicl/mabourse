import { money } from './format';
import { txIdOf } from './investments';

/** Actions suivies (Casablanca et quelques étrangères) : reconnaît la société et le nombre de titres dans une saisie, calcule la plus-value. */
const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const words = (s) => plain(s).split(/[^A-Z0-9]+/).filter(Boolean);

// Noms courants qui ne figurent pas dans le nom officiel de la société
const ALIASES = {
  IAM: 'ITISSALAT AL-MAGHRIB',
  'MAROC TELECOM': 'ITISSALAT AL-MAGHRIB',
  ATW: 'ATTIJARIWAFA BANK',
  BOA: 'BANK OF AFRICA',
};
// Mots trop courants pour désigner une société
const COMMON = new Set('ACTION ACTIONS TITRE TITRES BOURSE IPO VIREMENT INVESTISSEMENT VALEUR DHS MAD MAROC BANK BANQUE SOCIETE GROUP GROUPE CREDIT ASSURANCE CHAQUE CHA LAH UNE DES THE AND FOR ACHAT PROMO VENTE TERRAIN'.split(' '));

/** Son approché d'un mot : « ENERGIE » et « ENERGY », « LAPROPHANE » et « LAPROPHAN » donnent la même clé. */
const sound = (w) => w.replace(/PH/g, 'F').replace(/Y/g, 'I').replace(/(.)\1+/g, '$1').replace(/[EST]+$/, '');

/** true si les deux mots diffèrent d'une seule lettre (ajoutée, oubliée ou changée). */
function oneLetterApart(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (s, from) => s.slice(from);
  return rest(a, i + 1) === rest(b, i + 1) || rest(a, i + 1) === rest(b, i) || rest(a, i) === rest(b, i + 1);
}

/** Ressemblance de deux mots, de 0 (rien) à 1 (identiques). */
function likeness(a, b) {
  if (a === b) return 1;
  const [x, y] = [sound(a), sound(b)];
  if (a.length >= 5 && b.length >= 5 && x === y) return 0.95;
  if (a.length >= 5 && b.startsWith(a)) return 0.8; // « ATTIJARI » pour ATTIJARIWAFA
  return x.length >= 6 && y.length >= 6 && oneLetterApart(x, y) ? 0.7 : 0;
}

/**
 * Cours de la société citée dans le texte, même mal orthographiée ; undefined si aucune, ou si deux
 * sociétés conviennent autant (« Jet » seul : JET ENERGY ou JET CONTRACTORS).
 */
export function findQuote(text, quotes) {
  if (!quotes?.length) return undefined;
  const list = words(text);
  const joined = ` ${list.join(' ')} `;
  for (const [alias, name] of Object.entries(ALIASES)) if (joined.includes(` ${alias} `)) return quotes.find((q) => q.name === name);
  const full = quotes.filter((q) => joined.includes(` ${words(q.name).join(' ')} `)).sort((a, b) => b.name.length - a.name.length)[0];
  if (full) return full;
  const said = list.filter((w) => w.length >= 3 && !COMMON.has(w) && !/^\d+$/.test(w));
  const ranked = quotes
    .map((q) => ({
      q,
      score: words(q.name)
        .filter((w) => w.length >= 3 && !COMMON.has(w))
        .reduce((s, w) => s + Math.max(0, ...said.map((x) => likeness(x, w))), 0),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
  return ranked.length && ranked[0].score > (ranked[1]?.score ?? 0) + 0.01 ? ranked[0].q : undefined;
}

/** Achat d'actions reconnu dans une note libre, même sans le mot « action » : une société cotée et un nombre de titres. */
export const isStockNote = (note, quotes) => /\bactions?\b|\bbourse\b/i.test(String(note ?? '')) || (sharesIn(note) > 0 && Boolean(findQuote(note, quotes)));

/** « Action Sgtm 28 actions a 380 » donne 28 ; 0 si le nombre n'est pas écrit. */
export const sharesIn = (note) => Number(/(\d+)\s*(?:actions?|titres?)\b/i.exec(String(note ?? ''))?.[1]) || 0;

/** « Virement · Action Sgtm 28 actions a 380 » donne « SGTM ». */
export function stockName(note) {
  const m = /\bactions?\s+([a-zà-ÿ][\wà-ÿ-]+)/i.exec(String(note ?? ''));
  return m ? m[1].toUpperCase() : '';
}

// Un prix d'achat par titre à plus de 10 fois du cours, dans un sens ou l'autre : le nombre de titres est faux ou absent
export const plausible = (cost, quantity, price) => quantity > 0 && cost / quantity < price * 10 && cost / quantity > price / 10;

/**
 * true si l'achat noté dans une dépense est déjà compté dans une position du patrimoine (même société) :
 *  - position saisie à la main : elle fait foi, sauf pour un achat plus récent d'un autre nombre de titres ;
 *  - position née d'une autre opération : seulement si le nombre de titres et le montant sont les mêmes.
 */
export function alreadyHeld(t, assets, quotes) {
  if (!isStockNote(t.note, quotes)) return false;
  const quote = findQuote(t.note, quotes);
  if (!quote) return false;
  const shares = sharesIn(t.note);
  const amount = Number(t.amount) || 0;
  return assets.some((a) => {
    if (a.kind !== 'stock' || findQuote(`${a.symbol ?? ''} ${a.name}`, quotes)?.name !== quote.name) return false;
    const quantity = Number(a.quantity) || 0;
    const sameShares = shares > 0 && shares === quantity;
    if (txIdOf(a)) return sameShares && Math.abs(quantity * (Number(a.cost) || 0) - amount) <= amount * 0.05;
    return sameShares || String(t.date) <= String(a.date || '9999');
  });
}

/**
 * Une ligne par achat : { id, name, quantity, cost, price, value, gain, change, day, ready }.
 * `change` : variation du jour en % ; `day` : ce qu'elle a rapporté ou coûté aujourd'hui, en MAD.
 * `ready` : société reconnue et nombre de titres connu, donc plus-value calculable.
 */
export function stockPositions(entries, quotes) {
  return entries.map((e) => {
    const quote = findQuote(e.text, quotes);
    const ready = Boolean(quote) && plausible(e.cost, e.quantity, quote.price);
    const value = ready ? e.quantity * quote.price : null;
    return { ...e, quote, ready, price: quote?.price ?? null, change: quote?.change ?? 0, value, gain: ready ? value - e.cost : null, day: ready ? value - value / (1 + (quote.change ?? 0) / 100) : null };
  });
}

/** « 721,5 MAD (66,08 EUR, Paris) » pour une action étrangère, « 549,5 MAD » sinon. */
export const quoteText = (q) => `${money(q.price)}${q.market ? ` (${q.local.toLocaleString('fr-FR', { minimumFractionDigits: 2 })} ${q.currency}, ${q.market})` : ''}`;

/** Actif boursier au dernier cours connu ; inchangé si la société ou le nombre de titres est inconnu. */
export function atMarketPrice(asset, quotes) {
  if (asset.kind !== 'stock') return asset;
  const quote = findQuote(`${asset.symbol ?? ''} ${asset.name}`, quotes);
  const quantity = Number(asset.quantity) || 0;
  return quote && plausible(quantity * (Number(asset.cost) || 0), quantity, quote.price) ? { ...asset, price: quote.price } : asset;
}
