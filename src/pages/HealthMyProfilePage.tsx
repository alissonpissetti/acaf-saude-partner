import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { fetchDomain, fetchPortal, patchUnit, unitPatchWithoutPhotos } from '../api/client';
import { fetchMyHealthProfile, patchMyHealthProfile } from '../api/health';
import { CurrencyBrlInput } from '../components/CurrencyBrlInput';
import { HealthSpecialtyPicker } from '../components/HealthSpecialtyPicker';
import { UnitAddressFields } from '../components/UnitAddressFields';
import { UnitScopeBanner } from '../components/UnitSwitcher';
import { unitToAddressForm, type UnitAddressForm } from '../data/address';
import { setConnectDomain } from '../data/connectDomain';
import { isHealthClinicManager } from '../data/healthPortalAudience';
import { healthAtendimentoCopy } from '../data/portalCopy';
import { unitEditPath } from '../data/unitEditPaths';
import { useFlash } from '../flashContext';
import { usePortal } from '../portalContext';
import type { GymUnit } from '../types';
import './HealthMyProfilePage.css';

function clinicStatusLabel(status: string): string {
  if (status === 'active') return 'Ativo';
  if (status === 'pending') return 'Pendente';
  if (status === 'removed') return 'Removido';
  return status;
}

export function HealthMyProfilePage() {
  const flash = useFlash();
  const { healthSession, setProfessionalDisplayName } = usePortal();
  const managerAlso = isHealthClinicManager(healthSession);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [publicListing, setPublicListing] = useState(true);
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [soloUnitId, setSoloUnitId] = useState<string | null>(null);
  const [soloUnit, setSoloUnit] = useState<GymUnit | null>(null);
  const [consultPrice, setConsultPrice] = useState(0);
  const [addressForm, setAddressForm] = useState<UnitAddressForm>(unitToAddressForm({}));
  const [clinics, setClinics] = useState<
    Array<{
      linkId: string;
      networkName: string;
      unitId: string;
      status: string;
      visibleInApp: boolean;
    }>
  >([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [profile, domain] = await Promise.all([fetchMyHealthProfile(), fetchDomain()]);
      setConnectDomain(domain);
      setDisplayName(profile.displayName);
      setBio(profile.bio ?? '');
      setPublicListing(profile.publicListing);
      setSpecialties(profile.specialties);
      setClinics(profile.clinics);
      setSoloUnitId(profile.soloUnitId);

      if (profile.soloUnitId) {
        const portal = await fetchPortal('single');
        const unit = portal.units.find((u) => u.id === profile.soloUnitId) ?? portal.units[0] ?? null;
        if (unit) {
          setSoloUnit(unit);
          setAddressForm(unitToAddressForm(unit));
          setConsultPrice(unit.dailyPassPrice > 0 ? unit.dailyPassPrice : 0);
        }
      } else {
        setSoloUnit(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar perfil.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onAddressChange = (patch: Partial<UnitAddressForm>) => {
    setAddressForm((prev) => ({ ...prev, ...patch }));
    if (soloUnit) setSoloUnit({ ...soloUnit, ...patch });
  };

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const name = displayName.trim();
    if (name.length < 2) {
      setError('Informe como os pacientes devem ver seu nome.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await patchMyHealthProfile({
        displayName: name,
        bio: bio.trim() || null,
        specialties,
        publicListing,
      });
      if (Array.isArray(updated.clinics)) setClinics(updated.clinics);
      setProfessionalDisplayName(updated.displayName?.trim() || name);

      if (soloUnit) {
        const patched: GymUnit = {
          ...soloUnit,
          ...addressForm,
          unitName: name,
          description: `${name} · movly.saúde`,
          modalities: specialties.length ? specialties : soloUnit.modalities,
          dailyPassModalities: specialties.length ? specialties : soloUnit.dailyPassModalities,
          dailyPassPrice: consultPrice > 0 ? consultPrice : soloUnit.dailyPassPrice,
          dailyPassActive: true,
        };
        await patchUnit(soloUnit.id, unitPatchWithoutPhotos(patched), 'single');
        setSoloUnit(patched);
      }

      flash.success('Perfil salvo.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível salvar.';
      setError(msg);
      flash.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack health-profile-page">
      <UnitScopeBanner />

      <header className="health-profile-header">
        <h1 className="page-title">Meu perfil profissional</h1>
        <p className="page-subtitle">
          Nome, especialidades e biografia que os pacientes veem no app movly.saúde
          {soloUnitId ? ' no seu atendimento autônomo' : ' nas clínicas onde você atua'}.
          {managerAlso ? (
            <>
              {' '}
              Como gestor, a marca da clínica fica em <strong>Cadastro → Clínica</strong>.
            </>
          ) : null}
        </p>
      </header>

      {error ? (
        <p className="login-form-error" role="alert">
          {error}
        </p>
      ) : null}

      <section className="card health-profile-card" aria-labelledby="health-profile-form-title">
        <div className="health-profile-card-body">
          <h2 id="health-profile-form-title" className="health-profile-block-title">
            Dados no app
          </h2>
          <p className="health-profile-block-lead muted">
            Mantenha alinhado com o onboarding — alterações aqui refletem no atendimento exibido no app.
          </p>

          {loading ? (
            <p className="muted">Carregando perfil…</p>
          ) : (
            <form className="onb-unit-form" onSubmit={(ev) => void onSubmit(ev)}>
              <div className="field">
                <label htmlFor="health-profile-name">Nome profissional</label>
                <input
                  id="health-profile-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={saving}
                  required
                  minLength={2}
                  placeholder="Como os pacientes veem você"
                />
              </div>

              <div className="field">
                <label htmlFor="health-profile-bio">Sobre você (opcional)</label>
                <textarea
                  id="health-profile-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  disabled={saving}
                  placeholder="Formação, abordagem, público…"
                />
              </div>

              <HealthSpecialtyPicker
                label="Especialidades"
                value={specialties}
                onChange={setSpecialties}
                disabled={saving}
              />

              {soloUnitId ? (
                <>
                  <label className="health-profile-checkbox">
                    <input
                      type="checkbox"
                      checked={publicListing}
                      onChange={(e) => setPublicListing(e.target.checked)}
                      disabled={saving}
                    />
                    <span>Aparecer no app como profissional autônomo (busca geral do movly.saúde)</span>
                  </label>

                  <CurrencyBrlInput
                    label="Preço da consulta no app"
                    hint="Valor cobrado ao paciente por agendamento autônomo."
                    value={consultPrice}
                    onChange={setConsultPrice}
                    disabled={saving}
                  />

                  <h3 className="onb-unit-section-title">Endereço do atendimento</h3>
                  <UnitAddressFields value={addressForm} onChange={onAddressChange} disabled={saving} embedded />

                  <p className="health-profile-vitrine-hint">
                    Fotos, horário e mais detalhes do atendimento em{' '}
                    <Link to="/cadastro/vitrine">Cadastro → {healthAtendimentoCopy.menuVitrine}</Link>.
                  </p>
                </>
              ) : (
                <p className="muted" style={{ fontSize: '0.875rem' }}>
                  Preço e visibilidade em cada clínica podem ser ajustados pelo gestor. Use{' '}
                  <Link to="/cadastro/vitrine">{healthAtendimentoCopy.menuVitrine}</Link> ou a agenda em{' '}
                  <strong>Operação → Agenda</strong> no dia a dia.
                </p>
              )}

              <div className="health-profile-form-actions">
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Salvando…' : 'Salvar perfil'}
                </button>
                {!soloUnitId && clinics.some((c) => c.status === 'active') ? (
                  <Link className="btn btn-secondary" to="/cadastro/vitrine">
                    {healthAtendimentoCopy.menuVitrine}
                  </Link>
                ) : null}
              </div>

              {clinics.length > 0 ? (
                <section className="health-profile-clinics" aria-labelledby="health-profile-clinics-title">
                  <h3 id="health-profile-clinics-title" className="health-profile-block-title">
                    Clínicas vinculadas
                  </h3>
                  <ul className="health-profile-clinic-list">
                    {clinics.map((c) => (
                      <li key={c.linkId} className="health-profile-clinic-item">
                        <div>
                          <strong>{c.networkName}</strong>
                          <div className="health-profile-clinic-meta">
                            {clinicStatusLabel(c.status)}
                            {c.visibleInApp ? ' · visível no app' : ' · oculto no app'}
                          </div>
                        </div>
                        {c.unitId && c.status === 'active' ? (
                          <Link className="btn btn-ghost btn-sm" to={unitEditPath(c.unitId)}>
                            Configurar atendimento
                          </Link>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </form>
          )}
        </div>
      </section>
    </div>
  );
}