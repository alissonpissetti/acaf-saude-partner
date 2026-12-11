import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from 'react';
import type { OnboardingStepPersistHandle, OnboardingStepPersistOptions } from './onboardingStepPersist';
import {
  fetchDomain,
  fetchPartnerNetwork,
  patchPartnerNetwork,
  uploadPartnerNetworkLogo,
} from '../../api/client';
import { registerClinicManagerAsProfessional } from '../../api/health';
import { CurrencyBrlInput } from '../../components/CurrencyBrlInput';
import { HealthSpecialtyPicker } from '../../components/HealthSpecialtyPicker';
import { NetworkLogoUploadRow } from '../../components/NetworkLogoUploadRow';
import { setConnectDomain } from '../../data/connectDomain';
import { usePortal } from '../../portalContext';
import {
  emptyNetworkSocialContacts,
  NETWORK_SOCIAL_FIELD_DEFS,
} from '../../data/networkSocialFields';
import type { NetworkSocialContacts } from '../../types';
import '../NetworkEditPage.css';

type Props = {
  networkId: string;
  networkNameHint: string;
  managerDisplayName?: string;
  disabled?: boolean;
  onContinue: () => void;
  onSkip: () => void;
  onBack?: () => void;
};

export const PartnerOnboardingClinicManagerStep = forwardRef<
  OnboardingStepPersistHandle,
  Props
>(function PartnerOnboardingClinicManagerStep(
  {
    networkId,
    networkNameHint,
    managerDisplayName,
    disabled = false,
    onContinue,
    onSkip,
    onBack,
  },
  ref,
) {
  const { applyNetworkDetail } = usePortal();
  const [name, setName] = useState(networkNameHint);
  const [social, setSocial] = useState<NetworkSocialContacts>(emptyNetworkSocialContacts());
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [alsoAttends, setAlsoAttends] = useState<boolean | null>(null);
  const [alsoAttendsError, setAlsoAttendsError] = useState<string | null>(null);
  const [selfSpecialties, setSelfSpecialties] = useState<string[]>([]);
  const [selfPrice, setSelfPrice] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      try {
        const domain = await fetchDomain();
        setConnectDomain(domain);
      } catch {
        /* catálogo local */
      }
      const detail = await fetchPartnerNetwork();
      applyNetworkDetail(detail);
      setName(detail.name);
      setSocial({ ...emptyNetworkSocialContacts(), ...detail.social });
      setLogoUrl(detail.logoUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar os dados da clínica.');
    } finally {
      setLoading(false);
    }
  }, [applyNetworkDetail]);

  useEffect(() => {
    void load();
  }, [load]);

  const setSocialField = (key: keyof NetworkSocialContacts, value: string) => {
    setSocial((prev) => ({ ...prev, [key]: value }));
  };

  const onLogoUpload = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const updated = await uploadPartnerNetworkLogo(file);
      applyNetworkDetail(updated);
      setLogoUrl(updated.logoUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a logo.');
      throw e;
    } finally {
      setBusy(false);
    }
  };

  const pickAlsoAttends = (value: boolean) => {
    setAlsoAttends(value);
    setAlsoAttendsError(null);
  };

  const persistChanges = useCallback(
    async (options?: OnboardingStepPersistOptions) => {
      setError(null);
      if (options?.requireAlsoAttends && alsoAttends === null) {
        setAlsoAttendsError('Selecione uma opção para continuar.');
        return false;
      }

      try {
        const trimmedName = name.trim();
        if (trimmedName.length >= 2) {
          const updated = await patchPartnerNetwork({
            name: trimmedName,
            social,
          });
          applyNetworkDetail(updated);
          setName(updated.name);
          setSocial({ ...emptyNetworkSocialContacts(), ...updated.social });
          setLogoUrl(updated.logoUrl);
        }

        if (alsoAttends === true) {
          await registerClinicManagerAsProfessional(networkId, {
            displayName: managerDisplayName?.trim() || undefined,
            specialties: selfSpecialties,
            dailyPassPrice: selfPrice > 0 ? selfPrice : undefined,
            visibleInApp: true,
          });
        }
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
        return false;
      }
    },
    [
      alsoAttends,
      applyNetworkDetail,
      managerDisplayName,
      name,
      networkId,
      selfPrice,
      selfSpecialties,
      social,
    ],
  );

  useImperativeHandle(ref, () => ({ persistChanges }), [persistChanges]);

  const onSaveAndContinue = async () => {
    setBusy(true);
    const ok = await persistChanges({ requireAlsoAttends: true });
    setBusy(false);
    if (ok) onContinue();
  };

  const onSkipForNow = async () => {
    setBusy(true);
    const ok = await persistChanges({ requireAlsoAttends: true });
    setBusy(false);
    if (ok) onSkip();
  };

  const onBackClick = async () => {
    if (!onBack) return;
    setBusy(true);
    const ok = await persistChanges({ requireAlsoAttends: false });
    setBusy(false);
    if (ok) onBack();
  };

  const locked = disabled || busy || loading;
  const alsoAttendsChosen = alsoAttends !== null;

  return (
    <div className="onb-step-body onb-wizard-card">
      <p className="onb-step-kicker">Passo 3 de 4 · dados da clínica opcionais</p>
      <h2 className="onb-step-title">Dados da clínica</h2>
      <p className="onb-step-lead">
        Logo, nome exibido aos pacientes e contatos públicos da <strong>{networkNameHint}</strong>. Somente o gestor da
        clínica configura a rede; profissionais convidados têm um onboarding próprio.
      </p>

      {error ? (
        <p className="login-form-error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="muted">Carregando dados da clínica…</p>
      ) : (
        <form
            className="network-edit-form onb-network-form"
            onSubmit={(ev) => {
              ev.preventDefault();
              void onSaveAndContinue();
            }}
          >
            <NetworkLogoUploadRow
              logoUrl={logoUrl}
              disabled={locked}
              onLocalError={setError}
              onUpload={onLogoUpload}
            />

            <div className="field network-edit-field-full">
              <label htmlFor="onb-network-name">Nome da clínica (como os pacientes veem)</label>
              <input
                id="onb-network-name"
                value={name}
                onChange={(ev) => setName(ev.target.value)}
                minLength={2}
                disabled={locked}
                placeholder="Nome fantasia da clínica"
              />
            </div>

            <h3 className="network-edit-section-title">Contatos e redes</h3>
            <div className="network-edit-grid">
              {NETWORK_SOCIAL_FIELD_DEFS.map(({ key, label, placeholder }) => (
                <div key={key} className="field">
                  <label htmlFor={`onb-network-social-${key}`}>{label}</label>
                  <input
                    id={`onb-network-social-${key}`}
                    value={social[key]}
                    onChange={(ev) => setSocialField(key, ev.target.value)}
                    placeholder={placeholder}
                    disabled={locked}
                  />
                </div>
              ))}
            </div>

            <section
              className={`onb-clinic-self-attend${alsoAttendsError ? ' onb-clinic-self-attend--invalid' : ''}`}
              style={{ marginTop: 20 }}
              aria-labelledby="onb-also-attends-heading"
            >
              <h3 id="onb-also-attends-heading" className="network-edit-section-title">
                Você também atende pacientes nesta clínica?{' '}
                <span className="onb-required-mark" aria-hidden>
                  *
                </span>
              </h3>
              <p className="muted" style={{ fontSize: '0.875rem', marginBottom: 12 }}>
                Além de gerir a equipe, se você consulta com agenda própria, cadastre-se como profissional agora (sem
                precisar de outro convite).
              </p>
              <div
                className="field-append-segments"
                role="radiogroup"
                aria-required="true"
                aria-labelledby="onb-also-attends-heading"
                aria-invalid={alsoAttendsError ? true : undefined}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={alsoAttends === true}
                  className={
                    alsoAttends === true
                      ? 'field-append-segment field-append-segment--active'
                      : 'field-append-segment'
                  }
                  disabled={locked}
                  onClick={() => pickAlsoAttends(true)}
                >
                  Sim, também atendo
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={alsoAttends === false}
                  className={
                    alsoAttends === false
                      ? 'field-append-segment field-append-segment--active'
                      : 'field-append-segment'
                  }
                  disabled={locked}
                  onClick={() => pickAlsoAttends(false)}
                >
                  Não, só gestão
                </button>
              </div>
              {alsoAttendsError ? (
                <p className="login-form-error onb-field-error" role="alert">
                  {alsoAttendsError}
                </p>
              ) : null}

              {alsoAttends === true ? (
                <div className="onb-unit-form" style={{ marginTop: 16 }}>
                  <HealthSpecialtyPicker
                    label="Suas especialidades"
                    hint="Digite para ver sugestões do catálogo (ex.: Psico → Psicologia). Enter ou clique para adicionar."
                    value={selfSpecialties}
                    onChange={setSelfSpecialties}
                    disabled={locked}
                  />
                  <CurrencyBrlInput
                    label="Preço da sua consulta no app"
                    hint="Opcional — pode ajustar depois em Profissionais."
                    value={selfPrice}
                    onChange={setSelfPrice}
                    disabled={locked}
                  />
                </div>
              ) : null}
            </section>

            <div className="onb-step-actions onb-step-actions--with-back">
              {onBack ? (
                <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => void onBackClick()}>
                  Voltar
                </button>
              ) : null}
              <button
                type="submit"
                className="btn btn-primary"
                disabled={locked || !alsoAttendsChosen}
                title={!alsoAttendsChosen ? 'Responda se você também atende na clínica' : undefined}
              >
                {busy ? 'Salvando…' : 'Salvar e continuar'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={locked || !alsoAttendsChosen}
                title={!alsoAttendsChosen ? 'Responda se você também atende na clínica' : undefined}
                onClick={() => void onSkipForNow()}
              >
                Pular por agora
              </button>
            </div>
          </form>
      )}
    </div>
  );
});