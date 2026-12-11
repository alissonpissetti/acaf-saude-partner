import { useEffect } from 'react';
import { schedulePortalCopy } from '../data/portalCopy';

type Props = {
  id?: string;
  value: string;
  options: string[];
  onChange: (name: string) => void;
  disabled?: boolean;
  emptyHint?: string;
};

export function HealthProfessionalSelect({
  id,
  value,
  options,
  onChange,
  disabled = false,
  emptyHint,
}: Props) {
  useEffect(() => {
    if (options.length === 1 && !value.trim()) {
      onChange(options[0]!);
    }
  }, [options, value, onChange]);

  if (options.length === 0) {
    return (
      <p className="health-professional-select-empty">
        {emptyHint ?? schedulePortalCopy.scheduleNoProfessionalForSpecialty}
      </p>
    );
  }

  return (
    <select
      id={id}
      required
      value={options.includes(value) ? value : ''}
      disabled={disabled || options.length === 1}
      onChange={(ev) => onChange(ev.target.value)}
    >
      {options.length > 1 ? <option value="">Selecione o profissional…</option> : null}
      {options.map((name) => (
        <option key={name} value={name}>
          {name}
        </option>
      ))}
    </select>
  );
}