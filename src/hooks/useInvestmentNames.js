import { useMemo } from 'react';
import { useFinance } from '../context/FinanceContext';
import { NATURES, guessNature, natureOf } from '../utils/investments';
import { quoteText } from '../utils/bourse';

/**
 * Historique des noms d'investissements, proposé en liste déroulante dans les champs « Nom » :
 * biens du patrimoine, opérations d'investissement déjà saisies, et noms tapés sur cet appareil.
 * Le plus récent d'abord, sans doublon (casse ignorée).
 */
const KEY = 'mabourse-invest-names';
const MAX = 60;

function readHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter((x) => x?.name) : [];
  } catch {
    return [];
  }
}

/** Mémorise un nom saisi (à l'enregistrement). */
export function rememberInvestmentName(name, nature) {
  const clean = String(name ?? '').trim();
  if (!clean) return;
  const rest = readHistory().filter((x) => x.name.toLowerCase() !== clean.toLowerCase());
  try {
    localStorage.setItem(KEY, JSON.stringify([{ name: clean, nature, at: new Date().toISOString() }, ...rest].slice(0, MAX)));
  } catch {
    /* stockage indisponible */
  }
}

/** `stocks` : ajoute à la liste toutes les sociétés dont le cours est suivi. */
export function useInvestmentNames(stocks = false) {
  const { assets, transactions, bourse } = useFinance();
  return useMemo(() => {
    const entries = [
      ...assets.map((a) => ({ name: a.name, date: a.date, nature: natureOf(a), symbol: a.symbol })),
      ...transactions.filter((t) => t.invest && t.note).map((t) => ({ name: t.note, date: t.date, nature: guessNature(t.note) })),
      ...(stocks ? bourse.quotes.map((q) => ({ name: q.name, date: '', nature: 'actions', hint: quoteText(q) })) : []),
      ...readHistory().map((x) => ({ name: x.name, date: String(x.at).slice(0, 10), nature: x.nature })),
    ];
    const seen = new Set();
    return entries
      .filter((e) => String(e.name ?? '').trim())
      .sort((a, b) => String(b.date).localeCompare(String(a.date)))
      .filter((e) => {
        const k = e.name.trim().toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((e, i) => ({
        name: e.name.trim(),
        value: `${i}-${e.name}`,
        nature: e.nature,
        symbol: e.symbol,
        hint: e.hint ?? NATURES.find((x) => x.id === e.nature)?.label,
      }));
  }, [assets, transactions, stocks, bourse.quotes]);
}
