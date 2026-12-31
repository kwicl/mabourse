import { useEffect, useRef, useState } from 'react';
import { moneyParts, signedMoney } from '../../utils/format';
import { cashPending } from '../../utils/cashRegister';
import { animate as animateFrames } from '../../utils/animate';

const DURATION = 1100;
const TWEEN = 550;

/**
 * Montant avec décimales plus petites, et devise plus petite et grise (« 327 773,0 MAD »).
 * `sign` préfixe (+ / −) ; `hidden` masque le chiffre (solde caché).
 * `round` : arrondi à l'unité, sans décimales.
 * `animate` : le chiffre glisse vers sa nouvelle valeur.
 *   - juste après un enregistrement : il défile comme une caisse (paliers + montant ajouté qui s'envole) ;
 *   - sinon (changement de période…) : il compte en douceur depuis la valeur affichée.
 *   Joué même si le téléphone demande de réduire les animations (souvent activé par l'économie d'énergie).
 */
export default function Amount({ value, sign = '', hidden = false, className = '', animate = false, round = false }) {
  const [shown, setShown] = useState(value);
  const [delta, setDelta] = useState(null);
  const [cash, setCash] = useState(false);
  const current = useRef(value); // valeur affichée à l'instant (point de départ d'une nouvelle animation)

  useEffect(() => {
    const from = current.current;
    const settle = () => {
      current.current = value;
      setShown(value);
      setCash(false);
    };
    if (!animate || from === value || hidden || !Number.isFinite(from) || !Number.isFinite(value)) {
      settle();
      return undefined;
    }
    const register = cashPending();
    setCash(register);
    const duration = register ? DURATION : TWEEN;
    const stop = animateFrames(duration, (p) => {
      const eased = 1 - Math.pow(1 - p, 3);
      // Caisse : paliers comme les rouleaux d'une caisse mécanique ; période : glissement continu
      const k = register ? Math.round(eased * 24) / 24 : eased;
      const v = p >= 1 ? value : from + (value - from) * k;
      current.current = v;
      setShown(v);
      if (p >= 1) setCash(false);
    });
    if (!register) return stop;
    setDelta({ v: value - from, key: Date.now() });
    const t = setTimeout(() => setDelta(null), 1900);
    return () => {
      stop();
      clearTimeout(t);
    };
  }, [value, animate, hidden]);

  const amount = animate ? shown : value;
  const { number, currency } = moneyParts(round ? Math.round(amount) : amount);
  const [whole, decimals] = number.split(',');
  const rolling = animate && cash && shown !== value;
  return (
    <span className={`relative whitespace-nowrap ${className}`}>
      <span className={rolling ? 'cash-rolling' : ''}>
        {hidden ? '••••••' : `${sign}${whole}`}
        {/* Chiffres après la virgule : plus petits */}
        {!hidden && !round && decimals && <span className="text-[0.68em]">,{decimals}</span>}
      </span>
      <span className="ml-[0.25em] font-sans text-[0.55em] font-medium tracking-wide text-fg-muted">{currency}</span>
      {delta && !hidden && (
        <span key={delta.key} className="cash-delta" aria-hidden="true">
          {signedMoney(delta.v)}
        </span>
      )}
    </span>
  );
}
