import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  fetchHealthAvailability,
  updateHealthAppointment,
  type HealthFreeSlot,
} from '../api/healthCalendar';
import {
  formatCalendarDayLabel,
  shiftDate,
  todayDateInput,
} from '../data/modalityCalendar';
import { schedulePortalCopy } from '../data/portalCopy';
import { useFlash } from '../flashContext';
import { HealthAgendaInlineSpinner } from './HealthAgendaInlineSpinner';
import { HealthRescheduleSlotsSkeleton } from './HealthRescheduleSlotsSkeleton';
import { Modal } from './Modal';

const copy = schedulePortalCopy;

const RESCHEDULE_HORIZON_DAYS = 28;

type Props = {
  open: boolean;
  unitId: string;
  appointmentId: string;
  patientName: string;
  currentDate: string;
  currentStartTime: string;
  currentEndTime: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
};

function slotKeyOf(s: HealthFreeSlot): string {
  return `${s.occurrenceDate}|${s.startTime}|${s.endTime}`;
}

function isCurrentAppointmentSlot(
  s: HealthFreeSlot,
  currentDate: string,
  currentStartTime: string,
  currentEndTime: string,
): boolean {
  return (
    s.occurrenceDate === currentDate &&
    s.startTime === currentStartTime &&
    s.endTime === currentEndTime
  );
}

function firstSelectableSlotKey(
  slots: HealthFreeSlot[],
  currentDate: string,
  currentStartTime: string,
  currentEndTime: string,
): string {
  const pick = slots.find(
    (s) => !isCurrentAppointmentSlot(s, currentDate, currentStartTime, currentEndTime),
  );
  return pick ? slotKeyOf(pick) : '';
}

function defaultViewDate(
  slots: HealthFreeSlot[],
  fromDate: string,
  currentDate: string,
): string {
  const dates = [...new Set(slots.map((s) => s.occurrenceDate))].sort();
  if (dates.includes(currentDate)) return currentDate;
  const next = dates.find((d) => d >= fromDate);
  return next ?? fromDate;
}

function slotToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}

function clampDate(date: string, min: string, max: string): string {
  if (date < min) return min;
  if (date > max) return max;
  return date;
}

function sortSlots(a: HealthFreeSlot, b: HealthFreeSlot): number {
  return (
    a.occurrenceDate.localeCompare(b.occurrenceDate) ||
    a.startTime.localeCompare(b.startTime)
  );
}

function selectableSlots(
  slots: HealthFreeSlot[],
  currentDate: string,
  currentStartTime: string,
  currentEndTime: string,
): HealthFreeSlot[] {
  return slots
    .filter((s) => !isCurrentAppointmentSlot(s, currentDate, currentStartTime, currentEndTime))
    .sort(sortSlots);
}

function upcomingDatePreviews(
  slots: HealthFreeSlot[],
  currentDate: string,
  currentStartTime: string,
  currentEndTime: string,
  limit = 3,
): { date: string; count: number; first: HealthFreeSlot }[] {
  const available = selectableSlots(slots, currentDate, currentStartTime, currentEndTime);
  const dates = [...new Set(available.map((s) => s.occurrenceDate))].sort();
  return dates.slice(0, limit).map((date) => {
    const daySlots = available.filter((s) => s.occurrenceDate === date);
    return { date, count: daySlots.length, first: daySlots[0]! };
  });
}

function findNextSelectableSlot(
  slots: HealthFreeSlot[],
  currentDate: string,
  currentStartTime: string,
  currentEndTime: string,
  after: { occurrenceDate: string; startTime: string },
): HealthFreeSlot | null {
  const list = selectableSlots(slots, currentDate, currentStartTime, currentEndTime);
  if (list.length === 0) return null;
  const next = list.find(
    (s) =>
      s.occurrenceDate > after.occurrenceDate ||
      (s.occurrenceDate === after.occurrenceDate && s.startTime > after.startTime),
  );
  return next ?? null;
}

export function HealthAppointmentRescheduleModal({
  open,
  unitId,
  appointmentId,
  patientName,
  currentDate,
  currentStartTime,
  currentEndTime,
  onClose,
  onSaved,
}: Props) {
  const flash = useFlash();
  const [slots, setSlots] = useState<HealthFreeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotKey, setSlotKey] = useState('');
  const [viewDate, setViewDate] = useState(() => todayDateInput());
  const [saving, setSaving] = useState(false);

  const fromDate = todayDateInput();
  const toDate = shiftDate(fromDate, RESCHEDULE_HORIZON_DAYS);

  useEffect(() => {
    if (!open) return;
    setLoadingSlots(true);
    setSlotKey('');
    setViewDate(fromDate);
    void fetchHealthAvailability(unitId, fromDate, toDate, { excludeAppointmentId: appointmentId })
      .then((list) => {
        const future = list.filter((s) => s.occurrenceDate >= fromDate);
        setSlots(future);
        const initialDay = defaultViewDate(future, fromDate, currentDate);
        setViewDate(initialDay);
        const daySlots = future.filter((s) => s.occurrenceDate === initialDay);
        setSlotKey(
          firstSelectableSlotKey(daySlots, currentDate, currentStartTime, currentEndTime),
        );
      })
      .catch((e) => {
        flash.error(e instanceof Error ? e.message : 'Erro ao carregar horários.');
        setSlots([]);
      })
      .finally(() => setLoadingSlots(false));
  }, [
    open,
    unitId,
    appointmentId,
    fromDate,
    toDate,
    flash,
    currentDate,
    currentStartTime,
    currentEndTime,
  ]);

  const slotsOnViewDate = useMemo(
    () =>
      slots
        .filter((s) => s.occurrenceDate === viewDate)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [slots, viewDate],
  );

  const upcomingPreviews = useMemo(
    () => upcomingDatePreviews(slots, currentDate, currentStartTime, currentEndTime, 3),
    [slots, currentDate, currentStartTime, currentEndTime],
  );

  const selected = slots.find((s) => slotKeyOf(s) === slotKey);
  const unchanged =
    selected &&
    selected.occurrenceDate === currentDate &&
    selected.startTime === currentStartTime &&
    selected.endTime === currentEndTime;

  function changeViewDate(nextRaw: string) {
    const next = clampDate(nextRaw, fromDate, toDate);
    setViewDate(next);
    const daySlots = slots.filter((s) => s.occurrenceDate === next);
    setSlotKey(
      firstSelectableSlotKey(daySlots, currentDate, currentStartTime, currentEndTime),
    );
  }

  function shiftViewDate(deltaDays: number) {
    changeViewDate(shiftDate(viewDate, deltaDays));
  }

  function jumpToSlot(slot: HealthFreeSlot) {
    setViewDate(slot.occurrenceDate);
    setSlotKey(slotKeyOf(slot));
  }

  function goNextAvailable() {
    const anchor = selected
      ? { occurrenceDate: selected.occurrenceDate, startTime: selected.startTime }
      : { occurrenceDate: currentDate, startTime: currentStartTime };
    const next = findNextSelectableSlot(
      slots,
      currentDate,
      currentStartTime,
      currentEndTime,
      anchor,
    );
    if (next) {
      jumpToSlot(next);
      return;
    }
    const first = selectableSlots(slots, currentDate, currentStartTime, currentEndTime)[0];
    if (first) jumpToSlot(first);
  }

  const canGoNextAvailable = useMemo(() => {
    const list = selectableSlots(slots, currentDate, currentStartTime, currentEndTime);
    if (list.length === 0) return false;
    if (list.length === 1) {
      return !selected || slotKeyOf(list[0]!) !== slotKey;
    }
    const anchor = selected
      ? { occurrenceDate: selected.occurrenceDate, startTime: selected.startTime }
      : { occurrenceDate: currentDate, startTime: currentStartTime };
    return Boolean(
      findNextSelectableSlot(slots, currentDate, currentStartTime, currentEndTime, anchor),
    );
  }, [slots, currentDate, currentStartTime, currentEndTime, selected, slotKey]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!selected) {
      flash.error('Selecione um horário livre.');
      return;
    }
    if (unchanged) {
      flash.error('Escolha um horário diferente do atual.');
      return;
    }
    setSaving(true);
    try {
      const result = await updateHealthAppointment(appointmentId, {
        startAt: slotToIso(selected.occurrenceDate, selected.startTime),
        endAt: slotToIso(selected.occurrenceDate, selected.endTime),
      });
      if (result.googleCalendarSynced) {
        flash.success(copy.appointmentUpdatedGoogleToast || copy.appointmentUpdatedToast);
      } else {
        flash.success(copy.appointmentUpdatedToast);
        if (copy.appointmentCreatedGoogleMissedToast) {
          flash.error(copy.appointmentCreatedGoogleMissedToast);
        }
      }
      await onSaved();
      onClose();
    } catch (err) {
      flash.error(err instanceof Error ? err.message : 'Falha ao reagendar.');
    } finally {
      setSaving(false);
    }
  }

  const currentTimeLabel = `${currentStartTime}–${currentEndTime}`;
  const currentDayLabel = formatCalendarDayLabel(currentDate);
  const hasAnySlots = slots.length > 0;

  return (
    <Modal
      open={open}
      title={copy.appointmentRescheduleTitle}
      onClose={saving ? () => {} : onClose}
      panelClassName="health-appointment-settings-modal"
    >
      {saving ? (
        <div className="health-modal-saving-overlay" aria-live="polite">
          <HealthAgendaInlineSpinner label={copy.appointmentRescheduleSaving} />
        </div>
      ) : null}
      <p className="modality-schedule-section-lead health-appointment-modal-lead">
        {copy.appointmentRescheduleLead}
      </p>
      <p className="health-appointment-modal-date health-appointment-reschedule-current">
        {copy.appointmentRescheduleCurrent(patientName, currentDayLabel, currentTimeLabel)}
      </p>

      {loadingSlots ? (
        <>
          <p className="health-reschedule-loading-hint">{copy.appointmentRescheduleSlotsLoading}</p>
          <HealthRescheduleSlotsSkeleton />
        </>
      ) : !hasAnySlots ? (
        <p className="modality-schedule-empty">{copy.appointmentRescheduleNoSlots}</p>
      ) : (
        <form
          className={`health-appointment-form${saving ? ' health-appointment-form--saving' : ''}`}
          noValidate
          onSubmit={(e) => void submit(e)}
        >
          <div className="health-reschedule-date-toolbar">
            <label className="health-reschedule-date-field">
              <span className="health-reschedule-date-label">
                {copy.appointmentRescheduleDateLabel}
              </span>
              <input
                type="date"
                className="health-reschedule-date-input"
                min={fromDate}
                max={toDate}
                value={viewDate}
                disabled={saving}
                onChange={(ev) => changeViewDate(ev.target.value)}
              />
            </label>
            <div className="health-reschedule-date-nav" role="group" aria-label="Navegação por dia">
              <button
                type="button"
                className="btn btn-ghost health-reschedule-date-nav-btn"
                disabled={saving || viewDate <= fromDate}
                aria-label="Dia anterior"
                onClick={() => shiftViewDate(-1)}
              >
                ←
              </button>
              <button
                type="button"
                className="btn btn-ghost health-reschedule-date-nav-btn"
                disabled={saving || viewDate >= toDate}
                aria-label="Próximo dia"
                onClick={() => shiftViewDate(1)}
              >
                →
              </button>
              <button
                type="button"
                className="btn btn-secondary health-reschedule-next-available-btn"
                disabled={saving || !canGoNextAvailable}
                onClick={goNextAvailable}
              >
                {copy.appointmentRescheduleNextAvailable}
              </button>
            </div>
          </div>

          {upcomingPreviews.length > 0 ? (
            <div className="health-reschedule-upcoming">
              <p className="health-reschedule-upcoming-label">
                {copy.appointmentRescheduleUpcomingLabel}
              </p>
              <div className="health-reschedule-preview-row" role="list">
                {upcomingPreviews.map((preview) => (
                  <button
                    key={preview.date}
                    type="button"
                    role="listitem"
                    className={`health-reschedule-preview-card${
                      preview.date === viewDate ? ' is-active' : ''
                    }`}
                    disabled={saving}
                    onClick={() => jumpToSlot(preview.first)}
                  >
                    <span className="health-reschedule-preview-day">
                      {formatCalendarDayLabel(preview.date)}
                    </span>
                    <span className="health-reschedule-preview-meta">
                      {copy.appointmentReschedulePreviewSlots(preview.count)}
                    </span>
                    <span className="health-reschedule-preview-time">
                      {copy.appointmentReschedulePreviewFrom(
                        preview.first.startTime,
                        preview.first.endTime,
                      )}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="health-reschedule-days">
            <section className="health-reschedule-day" aria-labelledby="health-reschedule-view-day-title">
              <h3 id="health-reschedule-view-day-title" className="health-reschedule-day-title">
                {formatCalendarDayLabel(viewDate)}
              </h3>
              {slotsOnViewDate.length === 0 ? (
                <p className="modality-schedule-empty health-reschedule-day-empty">
                  {copy.appointmentRescheduleNoSlotsOnDay}
                </p>
              ) : (
                <div
                  className="health-appointment-slot-grid"
                  role="radiogroup"
                  aria-label={`Horários em ${formatCalendarDayLabel(viewDate)}`}
                >
                  {slotsOnViewDate.map((s) => {
                    const key = slotKeyOf(s);
                    const active = key === slotKey;
                    const isCurrent = isCurrentAppointmentSlot(
                      s,
                      currentDate,
                      currentStartTime,
                      currentEndTime,
                    );
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={active && !isCurrent}
                        aria-disabled={isCurrent}
                        disabled={saving || isCurrent}
                        className={`health-appointment-slot-chip ${active && !isCurrent ? 'is-active' : ''}${
                          isCurrent ? ' is-current-slot' : ''
                        }`}
                        onClick={() => {
                          if (isCurrent) return;
                          setSlotKey(key);
                        }}
                      >
                        <span className="health-appointment-slot-chip-time">
                          {s.startTime}–{s.endTime}
                          {isCurrent
                            ? ` · ${copy.appointmentRescheduleCurrentSlotLabel}`
                            : ''}
                        </span>
                        <span className="health-appointment-slot-chip-mod">{s.modality}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <div className="health-appointment-modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !selected || unchanged}
            >
              {saving ? copy.appointmentRescheduleSaving : copy.appointmentRescheduleSubmit}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}