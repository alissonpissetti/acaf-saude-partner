import { useId, useMemo, useRef, useState } from 'react';
import { getModalityCatalog } from '../data/connectDomain';
import { sortModalitiesAlphabetically } from '../data/modalitySort';
import './HealthSpecialtyPicker.css';

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  catalog?: string[];
  disabled?: boolean;
  label?: string;
  hint?: string;
};

function normalizeToken(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function canonicalFromCatalog(name: string, catalog: string[]): string | null {
  const q = name.trim().toLowerCase();
  if (!q) return null;
  return catalog.find((item) => item.toLowerCase() === q) ?? null;
}

export function HealthSpecialtyPicker({
  value,
  onChange,
  catalog: catalogProp,
  disabled = false,
  label = 'Especialidades',
  hint = 'Digite para buscar no catálogo ou adicione outra com Enter.',
}: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [open, setOpen] = useState(false);

  const catalog = useMemo(() => {
    const base = catalogProp?.length ? catalogProp : getModalityCatalog();
    return sortModalitiesAlphabetically(base);
  }, [catalogProp]);

  const selectedLower = useMemo(() => new Set(value.map((v) => v.toLowerCase())), [value]);

  const suggestions = useMemo(() => {
    const q = input.trim().toLowerCase();
    const pool = catalog.filter((name) => !selectedLower.has(name.toLowerCase()));
    if (!q) return pool.slice(0, 14);
    return pool.filter((name) => name.toLowerCase().includes(q)).slice(0, 14);
  }, [catalog, input, selectedLower]);

  const customDraft = normalizeToken(input);
  const showCustomOption =
    customDraft.length > 0 &&
    !canonicalFromCatalog(customDraft, catalog) &&
    !selectedLower.has(customDraft.toLowerCase());

  const addSpecialty = (raw: string) => {
    const canonical = canonicalFromCatalog(raw, catalog);
    const next = normalizeToken(canonical ?? raw);
    if (!next || selectedLower.has(next.toLowerCase())) {
      setInput('');
      setOpen(false);
      return;
    }
    onChange([...value, next]);
    setInput('');
    setOpen(false);
    inputRef.current?.focus();
  };

  const removeSpecialty = (name: string) => {
    onChange(value.filter((item) => item !== name));
  };

  return (
    <div className="health-specialty-picker field">
      <label htmlFor={listId}>{label}</label>
      {hint ? <p className="field-hint health-specialty-hint">{hint}</p> : null}

      {value.length > 0 ? (
        <div className="health-specialty-pills" role="list" aria-label="Especialidades selecionadas">
          {value.map((name) => (
            <button
              key={name}
              type="button"
              role="listitem"
              className="chip chip-active health-specialty-pill"
              disabled={disabled}
              onClick={() => removeSpecialty(name)}
              title={`Remover ${name}`}
            >
              {name}
              <span className="health-specialty-pill-x" aria-hidden>
                ×
              </span>
            </button>
          ))}
        </div>
      ) : null}

      <div className="health-specialty-combobox">
        <input
          ref={inputRef}
          id={listId}
          type="text"
          value={input}
          disabled={disabled}
          placeholder="Ex.: Psicologia"
          autoComplete="off"
          role="combobox"
          aria-expanded={open && (suggestions.length > 0 || showCustomOption)}
          aria-controls={`${listId}-listbox`}
          onFocus={() => setOpen(true)}
          onBlur={() => {
            window.setTimeout(() => setOpen(false), 140);
          }}
          onChange={(ev) => {
            setInput(ev.target.value);
            setOpen(true);
          }}
          onKeyDown={(ev) => {
            if (ev.key === 'Enter') {
              ev.preventDefault();
              if (suggestions.length === 1) {
                addSpecialty(suggestions[0]!);
                return;
              }
              if (customDraft) addSpecialty(customDraft);
              return;
            }
            if (ev.key === 'Backspace' && !input && value.length > 0) {
              onChange(value.slice(0, -1));
            }
            if (ev.key === 'Escape') setOpen(false);
          }}
        />

        {open && !disabled && (suggestions.length > 0 || showCustomOption) ? (
          <ul id={`${listId}-listbox`} className="health-specialty-suggestions" role="listbox">
            {suggestions.map((name) => (
              <li key={name} role="option">
                <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={() => addSpecialty(name)}>
                  {name}
                </button>
              </li>
            ))}
            {showCustomOption ? (
              <li className="health-specialty-suggestions-custom" role="option">
                <button
                  type="button"
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() => addSpecialty(customDraft)}
                >
                  Outro: <strong>{customDraft}</strong>
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>
    </div>
  );
}