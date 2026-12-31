/** Actions cotées à Casablanca : reconnaît la société et le nombre de titres dans une saisie, calcule la plus-value. */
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
const COMMON = new Set('ACTION ACTIONS TITRE TITRES BOURSE IPO VIREMENT INVESTISSEMENT VALEUR DHS MAD MAROC BANK BANQUE SOCIETE GROUP GROUPE CREDIT ASSURANCE CHAQUE CHA LAH UNE DES THE AND FOR ACHAT'.split(' '));

/** Cours de la société citée dans le texte ; undefined si aucune, ou si le doute est permis. */
export function findQuote(text, quotes) {
  if (!quotes?.length) return undefined;
  const list = words(text);
  const joined = ` ${list.join(' ')} `;
  for (const [alias, name] of Object.entries(ALIASES)) if (joined.includes(` ${alias} `)) return quotes.find((q) => q.name === name);
  const full = quotes.filter((q) => joined.includes(` ${words(q.name).join(' ')} `)).sort((a, b) => b.name.length - a.name.length)[0];
  if (full) return full;
  for (const w of list) {
    if (w.length < 3 || COMMON.has(w) || /^\d+$/.test(w)) continue;
    const hits = quotes.filter((q) => words(q.name).includes(w));
    if (hits.length === 1) return hits[0];
  }
  return undefined;
}

/** « Action Sgtm 28 actions a 380 » donne 28 ; 0 si le nombre n'est pas écrit. */
export const sharesIn = (note) => Number(/(\d+)\s*(?:actions?|titres?)\b/i.exec(String(note ?? ''))?.[1]) || 0;

/** « Virement · Action Sgtm 28 actions a 380 » donne « SGTM ». */
export function stockName(note) {
  const m = /\bactions?\s+([a-zà-ÿ][\wà-ÿ-]+)/i.exec(String(note ?? ''));
  return m ? m[1].toUpperCase() : '';
}

// Un prix d'achat par titre à plus de 10 fois du cours, dans un sens ou l'autre : le nombre de titres est faux ou absent
const plausible = (cost, quantity, price) => quantity > 0 && cost / quantity < price * 10 && cost / quantity > price / 10;

/**
 * Une ligne par achat : { id, name, quantity, cost, price, value, gain, change, ready }.
 * `ready` : société reconnue et nombre de titres connu, donc plus-value calculable.
 */
export function stockPositions(entries, quotes) {
  return entries.map((e) => {
    const quote = findQuote(e.text, quotes);
    const ready = Boolean(quote) && plausible(e.cost, e.quantity, quote.price);
    const value = ready ? e.quantity * quote.price : null;
    return { ...e, quote, ready, price: quote?.price ?? null, change: quote?.change ?? 0, value, gain: ready ? value - e.cost : null };
  });
}

/** Actif boursier au dernier cours connu ; inchangé si la société ou le nombre de titres est inconnu. */
export function atMarketPrice(asset, quotes) {
  if (asset.kind !== 'stock') return asset;
  const quote = findQuote(`${asset.symbol ?? ''} ${asset.name}`, quotes);
  const quantity = Number(asset.quantity) || 0;
  return quote && plausible(quantity * (Number(asset.cost) || 0), quantity, quote.price) ? { ...asset, price: quote.price } : asset;
}
