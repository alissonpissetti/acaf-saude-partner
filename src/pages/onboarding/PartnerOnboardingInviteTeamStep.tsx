import { useEffect, useState } from 'react';
import { fetchDomain } from '../../api/client';
import { createClinicProfessional } from '../../api/health';
import { CurrencyBrlInput } from '../../components/CurrencyBrlInput';
import {
  HealthProfessionalInviteResult,
  type HealthProfessionalInviteSnapshot,
} from '../../components/HealthProfessionalInviteResult';
import { HealthSpecialtyPicker } from '../../components/HealthSpecialtyPicker';
import { setConnectDomain } from '../../data/connectDomain';

type Props = {
  networkId: string;
  networkName: string;
  onFinish: () => void;
  onSkip: () => void;
  onBack?: () => void;
};

export function PartnerOnboardingInviteTeamStep({
  networkId,
  networkName,
  onFinish,
  onSkip,
  onBack,
}: Props) {
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [price, setPrice] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastInvite, setLastInvite] = useState<HealthProfessionalInviteSnapshot | null>(null);
  const [inviteNote, setInviteNote] = useState<string | null>(null);

  useEffect(() => {
    void fetchDomain()
      .then((domain) => setConnectDomain(domain))
      .catch(() => undefined);
  }, []);

  const onSendInvite = async () => {
    const name = displayName.trim();
    if (name.length < 2) {
      setError('Informe o nome do profissional.');
      return;
    }
    setBusy(true);
    setError(null);
    setInviteNote(null);
    try {
      const result = await createClinicProfessional(networkId, {
        displayName: name,
        email: email.trim() || undefined,
        specialties,
        dailyPassPrice: price > 0 ? price : undefined,
        visibleInApp: true,
      });
      if (result.inviteUrl) {
        const snapshot: HealthProfessionalInviteSnapshot = {
          inviteUrl: result.inviteUrl,
          expiresAt: result.expiresAt,
          displayName: result.invitedProfessional?.displayName ?? name,
          email: result.invitedProfessional?.email ?? (email.trim() || null),
          specialties: result.invitedProfessional?.specialties ?? [...specialties],
          dailyPassPrice: result.invitedProfessional?.dailyPassPrice ?? (price > 0 ? price : null),
          clinicName: networkName,
        };
        setLastInvite(snapshot);
        setInviteNote(null);
        setDisplayName('');
        setEmail('');
        setSpecialties([]);
        setPrice(0);
      } else if (result.alreadyLinked) {
        setInviteNote('Profissional já vinculado à clínica com login ativo.');
        setLastInvite(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível gerar o convite.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="onb-step-body onb-wizard-card">
      <p className="onb-step-kicker">Passo 4 de 4 · opcional</p>
      <h2 className="onb-step-title">Convidar profissionais</h2>
      <p className="onb-step-lead">
        Cada profissional recebe um link próprio de onboarding (perfil e agenda). A configuração da clínica{' '}
        <strong>{networkName}</strong> fica só com você, gestor.
      </p>

      {error ? (
        <p className="login-form-error" role="alert">
          {error}
        </p>
      ) : null}
      {lastInvite ? (
        <HealthProfessionalInviteResult
          invite={lastInvite}
          note={inviteNote}
          onNoteChange={setInviteNote}
        />
      ) : null}

      <div className="onb-unit-form">
        <div className="field">
          <label htmlFor="onb-invite-name">Nome do profissional</label>
          <input
            id="onb-invite-name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            disabled={busy}
            placeholder="Como aparece no app"
          />
        </div>
        <div className="field">
          <label htmlFor="onb-invite-email">E-mail (opcional)</label>
          <input
            id="onb-invite-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={busy}
            placeholder="Para pré-cadastro do convite"
          />
        </div>
        <HealthSpecialtyPicker
          label="Especialidades"
          value={specialties}
          onChange={setSpecialties}
          disabled={busy}
        />
        <CurrencyBrlInput
          label="Preço da consulta no app"
          hint="Opcional para este profissional."
          value={price}
          onChange={setPrice}
          disabled={busy}
        />
      </div>

      <div className="onb-step-actions onb-step-actions--split-row">
        <div className="onb-step-actions__cluster onb-step-actions__cluster--start">
          {onBack ? (
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onBack}>
              Voltar
            </button>
          ) : null}
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={onSkip}>
            Pular por agora
          </button>
        </div>
        <div className="onb-step-actions__cluster onb-step-actions__cluster--end">
          <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => void onSendInvite()}>
            {busy ? 'Gerando…' : 'Gerar link de convite'}
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={onFinish}>
            Ir para o portal
          </button>
        </div>
      </div>
    </div>
  );
}