import { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { NATURES, guessNature, isInvestmentCategory, linkedAsset, natureOf } from '../utils/investments';
import { alreadyHeld, isStockNote, sharesIn, stockName, stockPositions } from '../utils/bourse';

// « Virement · Promo vente appart kenitra icl » donne « Promo vente appart kenitra »
const shortName = (note) => stockName(note) || String(note).replace(/^(virement|ipo bourse|bourse)\s*·\s*/i, '').replace(/\s+icl$/i, '').trim();

/**
 * Investissements saisis :
 *  - `items` : biens suivis dans le patrimoine, du plus récent au plus ancien ;
 *  - `unlinked` : dépenses rangées en Investissement mais pas encore suivies (ni déjà comptées dans une position boursière) ;
 *  - `timeline` : les deux réunis, pour la frise (`nature` : devinée d'après la note si l'achat n'est pas suivi) ;
 *  - `stocks` : achats d'actions, comparés au dernier cours de Casablanca.
 */
export function useInvestments() {
  const { assets, transactions, categoryById, bourse } = useFinance();

  const items = useMemo(
    () => [...assets].filter((a) => NATURES.some((x) => x.kind === a.kind)).sort((x, y) => String(y.date).localeCompare(String(x.date))),
    [assets],
  );
  const unlinked = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'expense' && isInvestmentCategory(categoryById(t.categoryId, 'expense')) && !linkedAsset(assets, t.id) && !alreadyHeld(t, assets, bourse.quotes))
        .sort((x, y) => y.date.localeCompare(x.date)),
    [transactions, assets, categoryById, bourse.quotes],
  );
  const timeline = useMemo(
    () => [
      ...items.map((a) => ({ ...a, nature: natureOf(a) })),
      ...unlinked.map((t) => ({
        id: `tx-${t.id}`,
        nature: isStockNote(t.note, bourse.quotes) ? 'actions' : guessNature(t.note || categoryById(t.categoryId, 'expense')?.name),
        name: shortName(t.note || '') || categoryById(t.categoryId, 'expense')?.name || 'Investissement',
        date: t.date,
        kind: 'property',
        cost: Number(t.amount) || 0,
        price: '',
      })),
    ],
    [items, unlinked, categoryById, bourse.quotes],
  );
  const stocks = useMemo(
    () =>
      stockPositions(
        [
          ...items
            .filter((a) => a.kind === 'stock')
            .map((a) => ({ id: a.id, name: a.name, text: `${a.symbol ?? ''} ${a.name}`, date: a.date, quantity: Number(a.quantity) || 0, cost: (Number(a.quantity) || 0) * (Number(a.cost) || 0) })),
          ...unlinked
            .filter((t) => isStockNote(t.note, bourse.quotes))
            .map((t) => ({ id: `tx-${t.id}`, tx: t, name: stockName(t.note) || t.note, text: t.note, date: t.date, quantity: sharesIn(t.note), cost: Number(t.amount) || 0 })),
        ],
        bourse.quotes,
      ),
    [items, unlinked, bourse.quotes],
  );
  return { items, unlinked, timeline, stocks };
}
