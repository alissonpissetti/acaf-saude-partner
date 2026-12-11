import { useEffect, useId, useRef, useState } from 'react';
import {
  searchHealthPatients,
  type HealthPatientSearchItem,
} from '../api/healthCalendar';
import { formatCpfMask, formatMobileMask } from '../data/brazilPersonInput';
import { schedulePortalCopy } from '../data/portalCopy';
import './HealthPatientPicker.css';

const copy = schedulePortalCopy;

export type HealthAppointmentPatientForm = {
  userId: string | null;
  name: string;
  phone: string;
  email: string;
  cpf: string;
};

export const emptyHealthAppointmentPatient = (): HealthAppointmentPatientForm => ({
  userId: null,
  name: '',
  phone: '',
  email: '',
  cpf: '',
});

type Props = {
  unitId: string;
  inputId?: string;
  disabled?: boolean;
  value: HealthAppointmentPatientForm;
  onChange: (next: HealthAppointmentPatientForm) => void;
};

function itemKey(item: HealthPatientSearchItem): string {
  if (item.kind === 'platform_user') return `u:${item.userId}`;
  return `c:${item.name}|${item.phone ?? ''}|${item.email ?? ''}`;
}

export function HealthPatientPicker({ unitId, inputId, disabled, value, onChange }: Props) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(value.name);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<HealthPatientSearchItem[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    setQuery(value.name);
  }, [value.name, value.userId]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2 || disabled) {
      setItems([]);
      setLoading(false);
      setSearchError(null);
      return;
    }

    setLoading(true);
    setSearchError(null);
    const timer = window.setTimeout(() => {
      void searchHealthPatients(unitId, q)
        .then((rows) => {
          setItems(rows);
          setSearchError(null);
        })
        .catch((err) => {
          setItems([]);
          setSearchError(err instanceof Error ? err.message : 'Falha na busca.');
        })
        .finally(() => setLoading(false));
    }, 280);

    return () => window.clearTimeout(timer);
  }, [unitId, query, disabled]);

  const draft = query.trim();
  const showNewContact =
    draft.length >= 2 &&
    !items.some(
      (it) =>
        (it.kind === 'platform_user' && it.name.toLowerCase() === draft.toLowerCase()) ||
        (it.kind === 'prior_contact' && it.name.toLowerCase() === draft.toLowerCase()),
    );

  function pickPlatform(item: Extract<HealthPatientSearchItem, { kind: 'platform_user' }>) {
    onChange({
      userId: item.userId,
      name: item.name,
      phone: formatMobileMask((item.phone ?? '').replace(/\D/g, '')),
      email: item.email,
      cpf: formatCpfMask((item.cpf ?? '').replace(/\D/g, '')),
    });
    setQuery(item.name);
    setOpen(false);
  }

  function pickPrior(item: Extract<HealthPatientSearchItem, { kind: 'prior_contact' }>) {
    onChange({
      userId: item.patientUserId,
      name: item.name,
      phone: formatMobileMask((item.phone ?? '').replace(/\D/g, '')),
      email: item.email ?? '',
      cpf: formatCpfMask((item.cpf ?? '').replace(/\D/g, '')),
    });
    setQuery(item.name);
    setOpen(false);
  }

  function pickNewContact() {
    onChange({
      userId: null,
      name: draft,
      phone: value.phone,
      email: value.email,
      cpf: value.cpf,
    });
    setOpen(false);
    inputRef.current?.focus();
  }

  function clearPlatformLink() {
    onChange({ ...value, userId: null });
  }

  const listOpen = open && !disabled && draft.length >= 2;

  return (
    <div className="health-patient-picker">
      <p className="field-hint health-patient-picker-hint">
        {copy.newAppointmentPatientHint ??
          'Digite para buscar usuários Movly ou contatos de consultas anteriores.'}
      </p>

      {value.userId ? (
        <div className="health-patient-linked">
          <span className="health-patient-linked-badge">
            {copy.newAppointmentPatientPlatformBadge ?? 'Usuário Movly'}
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm health-patient-linked-clear"
            disabled={disabled}
            onClick={clearPlatformLink}
          >
            Trocar
          </button>
        </div>
      ) : null}

      <div className="health-patient-combobox">
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          value={query}
          disabled={disabled}
          autoComplete="off"
          placeholder="Nome, e-mail, CPF ou telefone"
          role="combobox"
          aria-expanded={listOpen}
          aria-controls={`${listId}-listbox`}
          aria-autocomplete="list"
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 160)}
          onChange={(ev) => {
            const next = ev.target.value;
            setQuery(next);
            onChange({
              userId: null,
              name: next,
              phone: value.phone,
              email: value.email,
              cpf: value.cpf,
            });
            setOpen(true);
          }}
          onKeyDown={(ev) => {
            if (ev.key === 'Escape') setOpen(false);
          }}
        />

        {listOpen ? (
          <ul id={`${listId}-listbox`} className="health-patient-suggestions" role="listbox">
            {loading ? (
              <li className="health-patient-suggestions-status" role="presentation">
                Buscando…
              </li>
            ) : null}
            {!loading && searchError ? (
              <li className="health-patient-suggestions-status health-patient-suggestions-error" role="presentation">
                {searchError}
              </li>
            ) : null}
            {!loading && !searchError && items.length === 0 ? (
              <li className="health-patient-suggestions-status" role="presentation">
                {copy.newAppointmentPatientEmpty ?? 'Nenhum cadastro encontrado com esse texto.'}
              </li>
            ) : null}
            {items.map((item) => (
              <li key={itemKey(item)} role="option">
                <button
                  type="button"
                  onMouseDown={(ev) => ev.preventDefault()}
                  onClick={() =>
                    item.kind === 'platform_user' ? pickPlatform(item) : pickPrior(item)
                  }
                >
                  <span className="health-patient-suggestion-name">{item.name}</span>
                  <span className="health-patient-suggestion-meta">
                    {item.kind === 'platform_user' ? (
                      <span className="health-patient-suggestion-badge">
                        {copy.newAppointmentPatientPlatformBadge ?? 'Usuário Movly'}
                      </span>
                    ) : (
                      <span className="health-patient-suggestion-badge health-patient-suggestion-badge--muted">
                        {copy.newAppointmentPatientPriorBadge ?? 'Consulta anterior'}
                      </span>
                    )}
                    {item.kind === 'platform_user'
                      ? [item.email, item.phone, item.cpf].filter(Boolean).join(' · ')
                      : [item.email, item.phone, item.cpf].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
            {showNewContact ? (
              <li className="health-patient-suggestions-custom" role="option">
                <button type="button" onMouseDown={(ev) => ev.preventDefault()} onClick={pickNewContact}>
                  {(copy.newAppointmentPatientNewContact?.(draft) ??
                    `Usar «${draft}» como novo contato`)}
                </button>
              </li>
            ) : null}
          </ul>
        ) : null}
      </div>

      {!value.userId && value.name.trim().length >= 2 ? (
        <p className="field-hint health-patient-contact-hint">
          {copy.newAppointmentPatientContactHint ??
            'Contato novo na Movly — telefone, e-mail e CPF são opcionais (úteis para convite futuro ao app).'}
        </p>
      ) : null}
    </div>
  );
}