import { useAppTheme } from '../theme/useAppTheme';
import { ensure, mix } from '../theme/themes';

// Revenus en bleu, dépenses en orange (lisibles sur la carte du thème)
const INCOME = '#2E9BD6';
const EXPENSE = '#EF7D3B';

/**
 * Couleurs des graphiques, dérivées des tokens du thème courant.
 * Les graphiques sont posés sur des cartes (couleur « second ») : variantes lisibles sur cette surface.
 */
export function useChartTheme() {
  const { theme: t } = useAppTheme();
  const s = t.onSecond;
  const income = ensure(INCOME, t.second, 3);
  const expense = ensure(EXPENSE, t.second, 3);
  return {
    dark: t.dark,
    surface: t.second,
    ink: t.textOnSecond,
    axis: s.muted,
    grid: mix(t.second, t.textOnSecond, 0.14),
    cursor: mix(t.second, t.textOnSecond, 0.3),
    track: mix(t.second, t.textOnSecond, 0.12),
    accent: s.accentGfx,
    accentSoft: mix(s.accentGfx, t.second, 0.3),
    income,
    incomeSoft: mix(income, t.second, 0.35),
    incomeInk: ensure(INCOME, t.second, 4.5),
    expense,
    expenseSoft: mix(expense, t.second, 0.35),
    expenseInk: ensure(EXPENSE, t.second, 4.5),
    warning: s.warningGfx,
    ramp: t.ramp,
    other: t.other,
    types: t.types,
  };
}
