import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from 'react';
import type { OnboardingStepPersistHandle, OnboardingStepPersistOptions } from './onboardingStepPersist';
import { fetchDomain, fetchPortal, patchUnit, unitPatchWithoutPhotos } from '../../api/client';
import { fetchMyHealthProfile, patchMyHealthProfile } from '../../api/health';
import { UnitAddressFields } from '../../components/UnitAddressFields';
import { CurrencyBrlInput } from '../../components/CurrencyBrlInput';
import { HealthSpecialtyPicker } from '../../components/HealthSpecialtyPicker';
import { setConnectDomain } from '../../data/connectDomain';
import { unitToAddressForm, type UnitAddressForm } from '../../data/address';
import type { GymUnit } from '../../types';

type Props = {
  mode: 'solo' | 'clinic';
  clinicName?: string;
  onContinue: () => void;
  onSkip: () => void;
  onBack?: () => void;
};

export const PartnerOnboardingProfessionalStep = forwardRef<OnboardingStepPersistHandle, Props>(
  function PartnerOnboardingProfessionalStep({ mode, clinicName, onContinue, onSkip, onBack }, ref) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [consultPrice, setConsultPrice] = useState(0);
  const [unit, setUnit] = useState<GymUnit | null>(null);
  const [addressForm, setAddressForm] = useState<UnitAddressForm>(unitToAddressForm({}));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profile, domain] = await Promise.all([fetchMyHealthProfile(), fetchDomain()]);
      setConnectDomain(domain);
      setDisplayName(profile.displayName);
      setBio(profile.bio ?? '');
      setSpecialties(profile.specialties);

      if (mode === 'solo' && profile.soloUnitId) {
        const portal = await fetchPortal('single');
        const soloUnit = portal.units.find((u) => u.id === profile.soloUnitId) ?? portal.units[0];
        if (soloUnit) {
          setUnit(soloUnit);
          setAddressForm(unitToAddressForm(soloUnit));
          setConsultPrice(soloUnit.dailyPassPrice > 0 ? soloUnit.dailyPassPrice : 0);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível carregar seu perfil.');
    } finally {
      setLoading(false);
    }
  }, [mode]);

  useEffect(() => {
    void load();
  }, [load]);

  const onAddressChange = (patch: Partial<UnitAddressForm>) => {
    setAddressForm((prev) => ({ ...prev, ...patch }));
    if (unit) setUnit({ ...unit, ...patch });
  };

  const persistChanges = useCallback(
    async (options?: OnboardingStepPersistOptions) => {
      setError(null);
      const name = displayName.trim();
      if (name.length < 2) {
        if (options?.requireStrict) {
          setError('Informe como os pacientes devem ver seu nome.');
          return false;
        }
        return true;
      }
      try {
        await patchMyHealthProfile({
          displayName: name,
          bio: bio.trim() || null,
          specialties,
          publicListing: true,
        });

        if (mode === 'solo' && unit) {
          const patched: GymUnit = {
            ...unit,
            ...addressForm,
            unitName: name,
            description: `${name} · movly.saúde`,
            modalities: specialties.length ? specialties : unit.modalities,
            dailyPassModalities: specialties.length ? specialties : unit.dailyPassModalities,
            dailyPassPrice: consultPrice > 0 ? consultPrice : unit.dailyPassPrice,
            dailyPassActive: true,
          };
          await patchUnit(unit.id, unitPatchWithoutPhotos(patched), 'single');
        }
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
        return false;
      }
    },
    [addressForm, bio, consultPrice, displayName, mode, specialties, unit],
  );

  useImperativeHandle(ref, () => ({ persistChanges }), [persistChanges]);

  const onSave = async () => {
    setBusy(true);
    const ok = await persistChanges({ requireStrict: true });
    setBusy(false);
    if (ok) onContinue();
  };

  const onBackClick = async () => {
    if (!onBack) return;
    setBusy(true);
    const ok = await persistChanges({ requireStrict: false });
    setBusy(false);
    if (ok) onBack();
  };

  const locked = busy || loading;

  return (
    <div className="onb-step-body onb-wizard-card">
      <p className="onb-step-kicker">Passo 3 de 3 · opcional</p>
      <h2 className="onb-step-title">Seu perfil profissional</h2>
      <p className="onb-step-lead">
        {mode === 'solo' ? (
          <>
            Como você aparece no app movly.saúde — nome, especialidades, preço da consulta e endereço do atendimento.
          </>
        ) : (
          <>
            Perfil visível aos pacientes na clínica <strong>{clinicName ?? 'vinculada'}</strong>. A gestão da rede fica
            com o administrador; aqui você só completa seu perfil e depois monta a agenda no portal.
          </>
        )}
      </p>

      {error ? (
        <p className="login-form-error" role="alert">
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="muted">Carregando…</p>
      ) : (
        <div className="onb-unit-form">
          <div className="field">
            <label htmlFor="onb-pro-name">Nome profissional</label>
            <input
              id="onb-pro-name"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              disabled={locked}
              placeholder="Como os pacientes veem você"
            />
          </div>

          <div className="field">
            <label htmlFor="onb-pro-bio">Sobre você (opcional)</label>
            <textarea
              id="onb-pro-bio"
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              disabled={locked}
              placeholder="Formação, abordagem, público…"
            />
          </div>

          <HealthSpecialtyPicker
            label="Especialidades"
            value={specialties}
            onChange={setSpecialties}
            disabled={locked}
          />

          {mode === 'solo' ? (
            <>
              <CurrencyBrlInput
                label="Preço da consulta no app"
                hint="Valor cobrado ao paciente por agendamento."
                value={consultPrice}
                onChange={setConsultPrice}
                disabled={locked}
              />
              <h3 className="onb-unit-section-title">Endereço do atendimento</h3>
              <UnitAddressFields value={addressForm} onChange={onAddressChange} disabled={locked} embedded />
            </>
          ) : (
            <p className="muted" style={{ fontSize: '0.875rem' }}>
              Preço e visibilidade na clínica podem ser definidos pelo gestor. Depois do onboarding, configure a agenda
              em <strong>Operação → Agenda</strong>.
            </p>
          )}

          <div className="onb-step-actions onb-step-actions--with-back">
            {onBack ? (
              <button type="button" className="btn btn-ghost" disabled={locked} onClick={() => void onBackClick()}>
                Voltar
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" disabled={locked} onClick={() => void onSave()}>
              {busy ? 'Salvando…' : 'Salvar e ir para o portal'}
            </button>
            <button type="button" className="btn btn-secondary" disabled={locked} onClick={onSkip}>
              Pular por agora
            </button>
          </div>
        </div>
      )}
    </div>
  );
});