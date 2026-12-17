import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  deleteHealthCalendarConnection,
  fetchHealthCalendarConnections,
  startGoogleCalendarOAuth,
  syncHealthCalendarConnection,
  updateGoogleCalendarReminders,
  type HealthCalendarConnection,
} from '../api/healthCalendar';
import { schedulePortalCopy } from '../data/portalCopy';
import { useFlash } from '../flashContext';
import { Modal } from './Modal';

const copy = schedulePortalCopy;

function connectionSummary(rows: HealthCalendarConnection[]): string {
  const google = rows.length;
  if (google === 0) return copy.calendarSettingsSummaryNone;
  if (google === 1) return copy.calendarSettingsSummaryOne('Google Agenda');
  return copy.calendarSettingsSummaryMany(google);
}

const REMINDER_OPTIONS = [
  { minutes: 5, label: '5 minutos antes' },
  { minutes: 10, label: '10 minutos antes' },
  { minutes: 15, label: '15 minutos antes' },
  { minutes: 30, label: '30 minutos antes' },
  { minutes: 60, label: '1 hora antes' },
  { minutes: 1440, label: '1 dia antes' },
];

function statusLabel(status: string): string {
  if (status === 'active') return 'Ativo';
  if (status === 'error') return 'Erro';
  return status;
}

export function HealthCalendarConnectionsCard() {
  const flash = useFlash();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<HealthCalendarConnection[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncingId, setSyncingId] = useState<string | null>(null);

  const summary = useMemo(() => connectionSummary(rows), [rows]);
  const googleRows = rows;

  const reload = useCallback(async () => {
    setLoading(true);
    try {
      const all = await fetchHealthCalendarConnections();
      setRows(
        all.filter((r) => r.provider === 'google' && r.status !== 'revoked'),
      );
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Erro ao carregar calendários.');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [flash]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const cal = params.get('calendar');
    if (cal === 'google_connected') {
      flash.success(copy.calendarGoogleConnectedToast);
      setOpen(true);
    } else if (cal === 'google_denied') {
      flash.error(copy.calendarGoogleDeniedToast);
      setOpen(true);
    } else if (cal === 'google_error') {
      const reason = params.get('reason');
      flash.error(reason?.trim() || copy.calendarGoogleErrorToast);
      setOpen(true);
    }
    if (cal) {
      params.delete('calendar');
      params.delete('reason');
      const next = `${window.location.pathname}${params.size ? `?${params}` : ''}`;
      window.history.replaceState({}, '', next);
      void reload();
    }
  }, [flash, reload]);

  async function onGoogle() {
    try {
      const { url } = await startGoogleCalendarOAuth();
      window.location.href = url;
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Falha ao abrir Google.');
    }
  }

  async function onSync(id: string) {
    setSyncingId(id);
    try {
      await syncHealthCalendarConnection(id);
      flash.success(copy.calendarSyncOkToast);
      await reload();
      window.dispatchEvent(new CustomEvent('health-calendar-synced'));
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Sync falhou.');
    } finally {
      setSyncingId(null);
    }
  }

  async function onDisconnect(id: string) {
    if (!window.confirm(copy.calendarDisconnectConfirm)) return;
    try {
      await deleteHealthCalendarConnection(id);
      flash.success(copy.calendarDisconnectedToast);
      await reload();
      window.dispatchEvent(new CustomEvent('health-calendar-synced'));
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Não foi possível desconectar.');
    }
  }

  const googleConnectLabel =
    googleRows.length === 0 ? copy.calendarConnectGoogle : copy.calendarConnectAnotherGoogle;

  return (
    <>
      <div className="health-calendar-settings-bar">
        <h2 className="health-calendar-settings-bar-label">{copy.calendarSettingsBarLabel}</h2>
        <p className="health-calendar-settings-bar-summary">{summary}</p>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setOpen(true);
            void reload();
          }}
        >
          {copy.calendarSettingsOpenButton}
        </button>
      </div>

      <Modal
        open={open}
        title={copy.calendarConnectionsTitle}
        onClose={() => setOpen(false)}
        panelClassName="health-calendar-settings-modal"
      >
        <p className="modality-schedule-section-lead">{copy.calendarConnectionsLead}</p>

        {loading ? (
          <p className="modality-schedule-empty">{copy.calendarLoading}</p>
        ) : (
          <section className="health-calendar-modal-section" aria-labelledby="health-cal-google-h">
            <h3 id="health-cal-google-h" className="health-calendar-section-title">
              {copy.calendarGoogleSectionTitle}
            </h3>
            <p className="health-calendar-connections-hint">{copy.calendarGoogleSectionHint}</p>
            {copy.calendarSyncBidirectionalHint ? (
              <p className="health-calendar-connections-hint health-calendar-connections-hint--compact">
                {copy.calendarSyncBidirectionalHint}
              </p>
            ) : null}
            <p className="health-calendar-connections-hint health-calendar-connections-hint--compact">
              {copy.calendarGoogleUnverifiedHint}
            </p>

            {googleRows.length > 0 ? (
              <ul className="health-calendar-connection-list">
                {googleRows.map((row) => (
                  <li key={row.id} className="health-calendar-connection-item">
                    <ConnectionDetails row={row} />
                    <ConnectionActions
                      row={row}
                      syncingId={syncingId}
                      onSync={onSync}
                      onDisconnect={onDisconnect}
                    />
                    <GoogleRemindersSettings row={row} onSaved={reload} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="health-calendar-empty-inline">{copy.calendarNone}</p>
            )}

            <button
              type="button"
              className={`btn btn-sm health-calendar-google-connect-btn ${googleRows.length === 0 ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => void onGoogle()}
            >
              {googleConnectLabel}
            </button>
          </section>
        )}
      </Modal>
    </>
  );
}

function ConnectionDetails({ row }: { row: HealthCalendarConnection }) {
  const title = row.googleAccountEmail?.trim() || copy.calendarGoogleAccountFallback;

  return (
    <div className="health-calendar-connection-main">
      <div className="health-calendar-connection-title-row">
        <strong className="health-calendar-connection-title">{title}</strong>
        {row.isPrimaryGoogle ? (
          <span className="health-calendar-primary-badge">{copy.calendarGooglePrimaryBadge}</span>
        ) : null}
        <span
          className={`health-calendar-status-pill health-calendar-status-pill--${row.status === 'active' ? 'ok' : row.status === 'error' ? 'err' : 'muted'}`}
        >
          {statusLabel(row.status)}
        </span>
      </div>
      <p className="health-calendar-meta">Calendário principal · sync ida e volta</p>
      {row.lastError ? (
        <p className="health-calendar-error" title={row.lastError}>
          {row.lastError}
        </p>
      ) : null}
      {row.lastSyncedAt ? (
        <p className="health-calendar-meta">
          Última sync: {new Date(row.lastSyncedAt).toLocaleString('pt-BR')}
        </p>
      ) : null}
    </div>
  );
}

function ConnectionActions({
  row,
  syncingId,
  onSync,
  onDisconnect,
}: {
  row: HealthCalendarConnection;
  syncingId: string | null;
  onSync: (id: string) => void;
  onDisconnect: (id: string) => void;
}) {
  return (
    <div className="health-calendar-connection-buttons">
      <button
        type="button"
        className="btn btn-ghost btn-sm"
        disabled={syncingId === row.id}
        onClick={() => void onSync(row.id)}
      >
        {syncingId === row.id ? 'Sincronizando…' : copy.calendarSyncNow}
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => void onDisconnect(row.id)}>
        Desconectar
      </button>
    </div>
  );
}
function GoogleRemindersSettings({
  row,
  onSaved,
}: {
  row: HealthCalendarConnection;
  onSaved: () => Promise<void>;
}) {
  const flash = useFlash();
  const [enabled, setEnabled] = useState(row.googleRemindersEnabled ?? false);
  const [minutes, setMinutes] = useState(row.googleReminderMinutes ?? 10);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(row.googleRemindersEnabled ?? false);
    setMinutes(row.googleReminderMinutes ?? 10);
  }, [row.googleRemindersEnabled, row.googleReminderMinutes]);

  async function save(next: { enabled: boolean; minutesBefore: number }) {
    setSaving(true);
    try {
      await updateGoogleCalendarReminders(row.id, next);
      flash.success('Lembretes do Google Agenda atualizados.');
      await onSaved();
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Não foi possível salvar os lembretes.');
      setEnabled(row.googleRemindersEnabled ?? false);
      setMinutes(row.googleReminderMinutes ?? 10);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="health-calendar-connection-main" style={{ flexBasis: '100%' }}>
      <strong className="health-calendar-connection-title">Lembretes no Google Agenda</strong>
      <p className="health-calendar-meta">
        Avisos (pop-up) nos eventos que o Movly cria no Google: consultas e horários de atendimento.
        Desligado por padrão.
      </p>
      <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
        <input
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(e) => {
            setEnabled(e.target.checked);
            void save({ enabled: e.target.checked, minutesBefore: minutes });
          }}
        />
        Avisar antes dos eventos
      </label>
      {enabled ? (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
          Antecedência
          <select
            value={minutes}
            disabled={saving}
            onChange={(e) => {
              const m = Number(e.target.value);
              setMinutes(m);
              void save({ enabled, minutesBefore: m });
            }}
          >
            {REMINDER_OPTIONS.map((o) => (
              <option key={o.minutes} value={o.minutes}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </div>
  );
}
