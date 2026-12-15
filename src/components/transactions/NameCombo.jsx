import { useId, useMemo, useState } from 'react';
import { History } from 'lucide-react';
import { categorySlug } from '../../utils/categoryStyle';

/**
 * Champ « Nom » d'un investissement qui se souvient des noms déjà saisis : liste déroulante
 * filtrée pendant la frappe (flèches + Entrée, ou toucher). `options` = [{ name, hint, value }].
 */
export default function NameCombo({ value, onChange, onPick, options, label = 'Nom', autoFocus = false }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const key = categorySlug(value);
  const shown = useMemo(
    () => options.filter((o) => categorySlug(o.name) !== key && (!key || categorySlug(o.name).includes(key))).slice(0, 8),
    [options, key],
  );
  const visible = open && shown.length > 0;

  const pick = (o) => {
    onPick(o);
    setOpen(false);
  };

  const onKey = (e) => {
    if (!visible) {
      if (e.key === 'ArrowDown' && shown.length) setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      pick(shown[Math.min(active, shown.length - 1)]);
    } else if (e.key === 'Escape') {
      // Ferme la liste sans fermer la fenêtre de saisie
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation?.();
      setOpen(false);
    }
  };

  return (
    <label className="relative flex min-w-0 flex-col gap-1.5 min-[420px]:col-span-2">
      <span className="label">{label}</span>
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
        role="combobox"
        aria-expanded={visible}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        autoFocus={autoFocus}
        className="input"
      />
      {visible && (
        <ul
          id={listId}
          role="listbox"
          className="surface-second absolute inset-x-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-2xl border border-line p-1 shadow-lift"
        >
          {shown.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={i === active}
              // mousedown : choisi avant que le champ perde le focus
              onMouseDown={(e) => {
                e.preventDefault();
                pick(o);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] ${i === active ? 'bg-fg/10' : ''}`}
            >
              <History size={14} className="shrink-0 text-fg-muted" />
              <span className="min-w-0 flex-1 truncate font-medium">{o.name}</span>
              {o.hint && <span className="shrink-0 text-[12px] text-fg-muted">{o.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </label>
  );
}
