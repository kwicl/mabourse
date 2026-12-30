import { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { NATURES, isInvestmentCategory, linkedAsset } from '../utils/investments';

/**
 * Investissements saisis :
 *  - `items` : biens suivis dans le patrimoine, du plus récent au plus ancien ;
 *  - `unlinked` : dépenses rangées en Investissement mais pas encore suivies ;
 *  - `timeline` : les deux réunis, pour la frise.
 */
export function useInvestments() {
  const { assets, transactions, categoryById } = useFinance();

  const items = useMemo(
    () => [...assets].filter((a) => NATURES.some((x) => x.kind === a.kind)).sort((x, y) => String(y.date).localeCompare(String(x.date))),
    [assets],
  );
  const unlinked = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'expense' && isInvestmentCategory(categoryById(t.categoryId, 'expense')) && !linkedAsset(assets, t.id))
        .sort((x, y) => y.date.localeCompare(x.date)),
    [transactions, assets, categoryById],
  );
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
  return { items, unlinked, timeline };
}
