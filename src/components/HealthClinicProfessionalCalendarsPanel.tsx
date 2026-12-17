import { useCallback, useEffect, useState } from 'react';
import type { ClinicProfessionalGoogleStatus } from '../api/healthCalendar';
import { schedulePortalCopy } from '../data/portalCopy';
import { useFlash } from '../flashContext';
import { usePortal } from '../portalContext';
import './HealthClinicProfessionalCalendarsPanel.css';

const copy = schedulePortalCopy;

function googleBadge(status: ClinicProfessionalGoogleStatus): { label: string; className: string } {
  switch (status) {
    case 'connected':
      return { label: copy.clinicCalendarsGoogleConnected, className: 'badge badge-paid' };
    case 'error':
      return {
        label: copy.clinicCalendarsGoogleError,
        className: 'badge clinic-calendars-badge-error',
      };
    case 'no_login':
      return {
        label: copy.clinicCalendarsGoogleNoLogin,
        className: 'badge clinic-calendars-badge-muted',
      };
    default:
      return { label: copy.clinicCalendarsGoogleDisconnected, className: 'badge badge-open' };
  }
}

function formatSync(iso: string | null): string {
  if (!iso) return copy.clinicCalendarsNeverSynced;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return copy.clinicCalendarsNeverSynced;
  return copy.clinicCalendarsLastSync(
    d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
  );
}

/** Gestor da clínica: status do Google Agenda por profissional e atalho para abrir a agenda de cada um. */
export function HealthClinicProfessionalCalendarsPanel() {
  const { state, isAllUnits, selectUnit, setUnitScope, clinicProfessionals, reloadClinicProfessionals } =
    usePortal();
  const flash = useFlash();
  const [loading, setLoading] = useState(clinicProfessionals === null);
  const [openingUnitId, setOpeningUnitId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      await reloadClinicProfessionals();
    } finally {
      setLoading(false);
    }
  }, [reloadClinicProfessionals]);

  useEffect(() => {
    void reload();
    const onSynced = () => void reload();
    window.addEventListener('health-calendar-synced', onSynced);
    return () => window.removeEventListener('health-calendar-synced', onSynced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openAgenda(unitId: string) {
    setOpeningUnitId(unitId);
    try {
      if (isAllUnits) setUnitScope('single');
      if (unitId !== state.activeUnitId) await selectUnit(unitId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Não foi possível abrir a agenda.');
    } finally {
      setOpeningUnitId(null);
    }
  }

  const rows = clinicProfessionals ?? [];

  return (
    <section className="card clinic-calendars-panel">
      <h2 className="section-title">{copy.clinicCalendarsTitle}</h2>
      <p className="clinic-calendars-lead">{copy.clinicCalendarsLead}</p>
      {loading && clinicProfessionals === null ? (
        <p className="clinic-calendars-empty">{copy.clinicCalendarsLoading}</p>
      ) : rows.length === 0 ? (
        <p className="clinic-calendars-empty">{copy.clinicCalendarsEmpty}</p>
      ) : (
        <ul className="clinic-calendars-list">
          {rows.map((row) => {
            const badge = googleBadge(row.googleStatus);
            const isCurrent = !isAllUnits && row.unitId === state.activeUnitId;
            return (
              <li key={row.linkId} className="clinic-calendars-row">
                <div className="clinic-calendars-info">
                  <strong className="clinic-calendars-name">{row.displayName}</strong>
                  <span className="clinic-calendars-meta">
                    {row.googleStatus === 'error' && row.googleLastError
                      ? row.googleLastError
                      : row.googleStatus === 'connected'
                        ? formatSync(row.googleLastSyncedAt)
                        : ''}
                  </span>
                </div>
                <span className={badge.className}>{badge.label}</span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={isCurrent || openingUnitId === row.unitId}
                  onClick={() => void openAgenda(row.unitId)}
                >
                  {isCurrent ? copy.clinicCalendarsCurrent : copy.clinicCalendarsOpenAgenda}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
