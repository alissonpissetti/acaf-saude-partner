import './HealthProfessionalInviteResult.css';

export type HealthProfessionalInviteSnapshot = {
  inviteUrl: string;
  expiresAt?: string;
  displayName: string;
  email?: string | null;
  specialties?: string[];
  clinicName?: string;
  dailyPassPrice?: number | null;
};

function formatExpiresAt(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(d);
}

function formatBrl(value: number | null | undefined): string | null {
  if (value == null || value <= 0) return null;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

type Props = {
  invite: HealthProfessionalInviteSnapshot;
  note?: string | null;
  onNoteChange?: (note: string) => void;
};

export function HealthProfessionalInviteResult({ invite, note, onNoteChange }: Props) {
  const expiresLabel = formatExpiresAt(invite.expiresAt);
  const priceLabel = formatBrl(invite.dailyPassPrice);
  const specs = invite.specialties?.filter(Boolean) ?? [];

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      onNoteChange?.('Link copiado.');
    } catch {
      onNoteChange?.('Copie o link manualmente.');
    }
  };

  return (
    <section className="health-invite-result" aria-live="polite">
      <h3 className="health-invite-result__title">Convite gerado</h3>
      <p className="health-invite-result__lead muted">
        Envie o link abaixo para <strong>{invite.displayName}</strong> concluir perfil e agenda
        {invite.clinicName ? (
          <>
            {' '}
            na clínica <strong>{invite.clinicName}</strong>
          </>
        ) : null}
        .
      </p>

      <dl className="health-invite-result__meta">
        <div>
          <dt>Profissional</dt>
          <dd>{invite.displayName}</dd>
        </div>
        {invite.email ? (
          <div>
            <dt>E-mail no convite</dt>
            <dd>{invite.email}</dd>
          </div>
        ) : null}
        {specs.length > 0 ? (
          <div>
            <dt>Especialidades</dt>
            <dd>{specs.join(' · ')}</dd>
          </div>
        ) : null}
        {priceLabel ? (
          <div>
            <dt>Preço no app</dt>
            <dd>{priceLabel}</dd>
          </div>
        ) : null}
        {expiresLabel ? (
          <div>
            <dt>Validade do link</dt>
            <dd>{expiresLabel}</dd>
          </div>
        ) : null}
      </dl>

      {note ? <p className="health-invite-result__note muted">{note}</p> : null}

      <label className="health-invite-result__url-label" htmlFor="health-invite-url-field">
        Link de onboarding
      </label>
      <div className="health-invite-result__url-row">
        <textarea
          id="health-invite-url-field"
          className="health-invite-result__url"
          readOnly
          rows={2}
          value={invite.inviteUrl}
          onFocus={(e) => e.target.select()}
        />
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => void copyLink()}>
          Copiar link
        </button>
      </div>
    </section>
  );
}