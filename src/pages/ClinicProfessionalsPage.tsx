import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { fetchDomain } from '../api/client';
import {
  createClinicProfessional,
  fetchClinicProfessionals,
  issueClinicProfessionalInvite,
  removeClinicProfessional,
  type ClinicProfessionalRow,
} from '../api/health';
import { CurrencyBrlInput } from '../components/CurrencyBrlInput';
import {
  HealthProfessionalInviteResult,
  type HealthProfessionalInviteSnapshot,
} from '../components/HealthProfessionalInviteResult';
import { HealthSpecialtyPicker } from '../components/HealthSpecialtyPicker';
import { UnitScopeBanner } from '../components/UnitSwitcher';
import { setConnectDomain } from '../data/connectDomain';
import { unitEditPath } from '../data/unitEditPaths';
import { formatBRL } from '../types';
import { usePortal } from '../portalContext';
import './ClinicProfessionalsPage.css';

function statusLabel(status: string): string {
  if (status === 'active') return 'Ativo';
  if (status === 'pending') return 'Pendente';
  if (status === 'removed') return 'Removido';
  return status;
}

function statusClass(status: string): string {
  if (status === 'active') return 'clinic-pro-status--active';
  if (status === 'pending') return 'clinic-pro-status--pending';
  return 'clinic-pro-status--removed';
}

export function ClinicProfessionalsPage() {
  const { healthSession } = usePortal();
  const networkId =
    healthSession?.managedClinics[0]?.networkId ?? healthSession?.clinicManagerNetworkIds[0] ?? '';
  const networkName = healthSession?.managedClinics[0]?.networkName ?? 'Clínica';

  const [rows, setRows] = useState<ClinicProfessionalRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastInvite, setLastInvite] = useState<HealthProfessionalInviteSnapshot | null>(null);
  const [inviteNote, setInviteNote] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [dailyPassPrice, setDailyPassPrice] = useState(0);
  const [saving, setSaving] = useState(false);
  const [inviteFormOpen, setInviteFormOpen] = useState(false);
  const [copyingLinkId, setCopyingLinkId] = useState<string | null>(null);

  const openInviteForm = () => {
    setLastInvite(null);
    setInviteNote(null);
    setError(null);
    setInviteFormOpen(true);
  };

  const closeInviteForm = () => {
    if (saving) return;
    setInviteFormOpen(false);
    setDisplayName('');
    setEmail('');
    setSpecialties([]);
    setDailyPassPrice(0);
  };

  useEffect(() => {
    void fetchDomain()
      .then((domain) => setConnectDomain(domain))
      .catch(() => undefined);
  }, []);

  const reload = useCallback(async () => {
    if (!networkId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchClinicProfessionals(networkId);
      setRows(list.filter((r) => r.status !== 'removed'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao carregar profissionais.');
    } finally {
      setLoading(false);
    }
  }, [networkId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function onAdd(e: FormEvent) {
    e.preventDefault();
    const name = displayName.trim();
    if (name.length < 2) {
      setError('Informe o nome do profissional.');
      return;
    }
    if (!networkId) return;
    setSaving(true);
    setError(null);
    setLastInvite(null);
    setInviteNote(null);
    try {
      const result = await createClinicProfessional(networkId, {
        displayName: name,
        email: email.trim() || undefined,
        specialties,
        dailyPassPrice: dailyPassPrice > 0 ? dailyPassPrice : undefined,
        visibleInApp: true,
      });
      if (result.inviteUrl) {
        setLastInvite({
          inviteUrl: result.inviteUrl,
          expiresAt: result.expiresAt,
          displayName: result.invitedProfessional?.displayName ?? name,
          email: result.invitedProfessional?.email ?? (email.trim() || null),
          specialties: result.invitedProfessional?.specialties ?? [...specialties],
          dailyPassPrice:
            result.invitedProfessional?.dailyPassPrice ?? (dailyPassPrice > 0 ? dailyPassPrice : null),
          clinicName: networkName,
        });
        setDisplayName('');
        setEmail('');
        setSpecialties([]);
        setDailyPassPrice(0);
        setInviteFormOpen(false);
      } else if (result.alreadyLinked) {
        setInviteNote('Profissional já vinculado à clínica com login ativo.');
        setInviteFormOpen(false);
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível cadastrar.');
    } finally {
      setSaving(false);
    }
  }

  async function onCopyExistingInvite(row: ClinicProfessionalRow) {
    if (!networkId) return;
    setCopyingLinkId(row.linkId);
    setError(null);
    try {
      const result = await issueClinicProfessionalInvite(networkId, row.linkId);
      setLastInvite({
        inviteUrl: result.inviteUrl,
        expiresAt: result.expiresAt,
        displayName: result.invitedProfessional?.displayName ?? row.displayName,
        email: result.invitedProfessional?.email ?? null,
        specialties: result.invitedProfessional?.specialties ?? row.specialties,
        dailyPassPrice:
          result.invitedProfessional?.dailyPassPrice ??
          (row.dailyPassPrice > 0 ? row.dailyPassPrice : null),
        clinicName: networkName,
      });
      setInviteNote(null);
      setInviteFormOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível obter o link de convite.');
    } finally {
      setCopyingLinkId(null);
    }
  }

  async function onRemove(linkId: string, name: string) {
    if (!networkId) return;
    if (!window.confirm(`Remover o vínculo de ${name} desta clínica? O profissional mantém login e histórico.`)) {
      return;
    }
    try {
      await removeClinicProfessional(networkId, linkId);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível remover.');
    }
  }

  if (!healthSession?.roles.isClinicManager) {
    return (
      <div className="page-stack">
        <div className="card">
          <p className="muted">Acesso restrito ao gestor da clínica.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="page-stack clinic-professionals-page">
      <UnitScopeBanner />

      <header className="clinic-professionals-header">
        <h1 className="page-title">Profissionais</h1>
        <p className="page-subtitle">
          Equipe da <strong>{networkName}</strong> — convide cada profissional com link próprio de onboarding e
          configure agenda, endereço e especialidades no app.
        </p>
      </header>

      {error ? (
        <p className="login-form-error" role="alert">
          {error}
        </p>
      ) : null}

      <section
        className={`card clinic-professionals-card clinic-pro-invite-card${
          inviteFormOpen ? ' clinic-pro-invite-card--open' : ''
        }`}
        aria-labelledby="clinic-pro-add-title"
      >
        <div className="clinic-professionals-card-body">
          <div className="clinic-pro-invite-head">
            <div>
              <h2 id="clinic-pro-add-title" className="clinic-professionals-block-title">
                Convites
              </h2>
              <p className="clinic-professionals-block-lead muted">
                Link próprio de onboarding para cada profissional (perfil e agenda). Quem ainda não tem login pode
                ter o convite recopiado na tabela <strong>Equipe</strong>.
              </p>
            </div>
            {!inviteFormOpen ? (
              <button type="button" className="btn btn-primary" onClick={openInviteForm} disabled={!networkId}>
                Novo convite
              </button>
            ) : null}
          </div>

          {lastInvite ? (
            <div className="clinic-pro-invite-result-wrap">
              <HealthProfessionalInviteResult
                invite={lastInvite}
                note={inviteNote}
                onNoteChange={setInviteNote}
              />
              {!inviteFormOpen ? (
                <button type="button" className="btn btn-secondary btn-sm clinic-pro-invite-another" onClick={openInviteForm}>
                  Gerar outro convite
                </button>
              ) : null}
            </div>
          ) : inviteNote ? (
            <p className="muted clinic-pro-invite-note">{inviteNote}</p>
          ) : null}

          {inviteFormOpen ? (
            <form className="onb-unit-form clinic-pro-invite-form" onSubmit={(ev) => void onAdd(ev)}>
              <div className="field">
                <label htmlFor="clinic-pro-name">Nome do profissional</label>
                <input
                  id="clinic-pro-name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  disabled={saving}
                  required
                  minLength={2}
                  placeholder="Como aparece no app"
                  autoFocus
                />
              </div>
              <div className="field">
                <label htmlFor="clinic-pro-email">E-mail (opcional)</label>
                <input
                  id="clinic-pro-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={saving}
                  placeholder="Para reutilizar profissional já cadastrado na plataforma"
                />
              </div>
              <HealthSpecialtyPicker
                label="Especialidades"
                value={specialties}
                onChange={setSpecialties}
                disabled={saving}
              />
              <CurrencyBrlInput
                label="Preço da consulta no app"
                hint="Opcional — pode ajustar depois na equipe."
                value={dailyPassPrice}
                min={0}
                max={9999.99}
                disabled={saving}
                onChange={setDailyPassPrice}
              />
              <div className="clinic-professionals-form-actions">
                <button type="button" className="btn btn-ghost" disabled={saving} onClick={closeInviteForm}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving || !networkId}>
                  {saving ? 'Gerando…' : 'Gerar convite'}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      </section>

      <section className="card clinic-professionals-card" aria-labelledby="clinic-pro-team-title">
        <div className="clinic-professionals-card-body clinic-professionals-block">
          <div className="clinic-professionals-list-head">
            <h2 id="clinic-pro-team-title" className="clinic-professionals-block-title">
              Equipe
            </h2>
            <p className="clinic-professionals-count">
              {loading ? 'Carregando…' : `${rows.length} profissional${rows.length === 1 ? '' : 'is'}`}
            </p>
          </div>

          {loading ? (
            <p className="muted">Carregando equipe…</p>
          ) : rows.length === 0 ? (
            <p className="clinic-pro-empty">
              Nenhum profissional vinculado ainda. Clique em <strong>Novo convite</strong> para enviar o primeiro link.
            </p>
          ) : (
            <div className="table-wrap">
              <table className="data-table clinic-professionals-table">
                <thead>
                  <tr>
                    <th>Profissional</th>
                    <th>Vínculo</th>
                    <th>Login</th>
                    <th>Consulta</th>
                    <th aria-label="Ações" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => {
                    const specs = row.specialties?.filter(Boolean) ?? [];
                    return (
                      <tr key={row.linkId}>
                        <td>
                          <div className="clinic-pro-name-cell">
                            <span className="clinic-pro-name">{row.displayName}</span>
                            {specs.length > 0 ? (
                              <span className="clinic-pro-specs">{specs.join(' · ')}</span>
                            ) : null}
                          </div>
                        </td>
                        <td>
                          <span className={`clinic-pro-status ${statusClass(row.status)}`}>
                            {statusLabel(row.status)}
                          </span>
                        </td>
                        <td>
                          <span className="clinic-pro-login">{row.hasLogin ? 'Ativo' : 'Aguardando convite'}</span>
                        </td>
                        <td>
                          {row.dailyPassPrice > 0 ? formatBRL(row.dailyPassPrice) : <span className="muted">—</span>}
                        </td>
                        <td>
                          <div className="clinic-pro-actions">
                            {!row.hasLogin ? (
                              <button
                                type="button"
                                className="btn btn-secondary btn-sm"
                                disabled={copyingLinkId === row.linkId}
                                onClick={() => void onCopyExistingInvite(row)}
                              >
                                {copyingLinkId === row.linkId ? 'Gerando…' : 'Copiar convite'}
                              </button>
                            ) : null}
                            <Link to={unitEditPath(row.unitId)} className="btn btn-secondary btn-sm">
                              Agenda e vitrine
                            </Link>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void onRemove(row.linkId, row.displayName)}
                            >
                              Remover
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}