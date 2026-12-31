import { CircleCheck, TriangleAlert } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import { money } from '../../utils/format';
import { findQuote, plausible, quoteText } from '../../utils/bourse';

/**
 * Contrôle en direct d'une saisie d'action : société reconnue et à quel cours, sinon ce qu'il faut corriger.
 * `quantity`, `cost` (total payé, en MAD) : nombres, 0 s'ils ne sont pas encore saisis.
 */
export default function StockCheck({ name, quantity, cost, className = '' }) {
  const { bourse } = useFinance();
  if (!String(name ?? '').trim() || !bourse.quotes.length) return null;
  const quote = findQuote(name, bourse.quotes);
  const unit = quantity > 0 ? cost / quantity : 0;
  const problem = !quote
    ? 'Société non reconnue : son cours ne sera pas actualisé. Choisissez un nom de la liste.'
    : !(quantity > 0)
      ? 'Indiquez le nombre de titres pour calculer la plus-value.'
      : cost > 0 && !plausible(cost, quantity, quote.price)
        ? `Prix payé de ${money(unit)} par titre, très loin du cours : vérifiez le nombre de titres et le montant, en MAD.`
        : null;
  const Icon = problem ? TriangleAlert : CircleCheck;
  return (
    <div className={`flex items-start gap-2 text-[12px] ${problem ? 'text-warning' : 'text-success'} ${className}`} role="status">
      <Icon size={15} className="mt-px shrink-0" />
      <span>
        {quote && <b>{quote.name} · {quoteText(quote)}</b>}
        {quote && ' · '}
        {problem ?? 'cours actualisé automatiquement.'}
      </span>
    </div>
  );
}
