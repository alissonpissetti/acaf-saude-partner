import { useState, type ReactNode } from 'react';
import { HealthDayAgendaSkeleton } from './HealthDayAgendaSkeleton';
import { HealthAppointmentRescheduleModal } from './HealthAppointmentRescheduleModal';
import {
  cancelHealthAppointment,
  type HealthCalendarEvent,
} from '../api/healthCalendar';
import {
  buildHealthDayHourBlocks,
  buildHealthDayTimeline,
  healthDayTimelineStats,
  type HealthDayTimelineItem,
} from '../data/healthDayTimeline';
import type { BlockedDaySlot, DaySlotRow } from '../data/modalityOccurrences';
import {
  daySlotOccupancyLabel,
  daySlotReservationsSummary,
  slotTimePhase,
} from '../data/modalityOccurrences';
import { schedulePortalCopy } from '../data/portalCopy';
import { useFlash } from '../flashContext';
import { AppointmentAttendanceControls } from './ConsultationCheckIn';
import type { HealthAppointmentAttendance } from '../data/healthSlotBookings';

/** Consulta realizada (QR) ou já estornada: não pode mais ser cancelada/remarcada. */
function attendanceIsFinal(a?: HealthAppointmentAttendance): boolean {
  return a?.status === 'checked_in' || a?.status === 'no_show';
}
const copy = schedulePortalCopy;

export type HealthDaySlotRef = {
  slotTemplateId?: string;
  overrideId?: string;
  occurrenceKey?: string;
};

export type HealthDayBookableSlot = {
  startTime: string;
  endTime: string;
  modality?: string;
  /** Fora da grade (faixa «Livre» na timeline). */
  openWindow?: boolean;
};

type Props = {
  unitId: string;
  date: string;
  slotRows: DaySlotRow[];
  blockedSlots: BlockedDaySlot[];
  events: HealthCalendarEvent[];
  loading?: boolean;
  refreshing?: boolean;
  hideStatsBar?: boolean;
  canCancelAppointments: boolean;
  canManageSlots: boolean;
  canBookAppointments?: boolean;
  onBookSlot?: (slot: HealthDayBookableSlot) => void;
  onBlockSlot: (ref: HealthDaySlotRef) => void;
  onUnblockSlot: (ref: HealthDaySlotRef) => void;
  onMarkTimeRangeAsFree?: (range: { startTime: string; endTime: string }) => void;
  onAddSlotToGrade?: (range: { startTime: string; endTime: string }) => void;
  onChanged: () => void | Promise<void>;
};

export function HealthDayAgendaOverview({
  unitId,
  date,
  slotRows,
  blockedSlots,
  events,
  loading = false,
  refreshing = false,
  hideStatsBar = false,
  canCancelAppointments,
  canManageSlots,
  canBookAppointments = false,
  onBookSlot,
  onBlockSlot,
  onUnblockSlot: _onUnblockSlot,
  onMarkTimeRangeAsFree: _onMarkTimeRangeAsFree,
  onAddSlotToGrade,
  onChanged,
}: Props) {
  const flash = useFlash();
  const [rescheduleAppointment, setRescheduleAppointment] = useState<{
    id: string;
    patientName: string;
    date: string;
    startTime: string;
    endTime: string;
  } | null>(null);
  const [actionPending, setActionPending] = useState(false);
  const agendaBusy = actionPending || refreshing;

  const hourBlocks = buildHealthDayHourBlocks(date, slotRows, blockedSlots, events);
  const stats = healthDayTimelineStats(
    buildHealthDayTimeline(date, slotRows, blockedSlots, events),
  );

  async function runWithAgendaBusy(work: () => Promise<void>) {
    setActionPending(true);
    try {
      await work();
    } finally {
      setActionPending(false);
    }
  }

  async function onCancel(id: string, paid = false) {
    const msg = paid
      ? `${copy.appointmentCancelConfirm}\n\nConsulta paga pelo app: o pagamento será estornado ao paciente.`
      : copy.appointmentCancelConfirm;
    if (!window.confirm(msg)) return;
    await runWithAgendaBusy(async () => {
      try {
        await cancelHealthAppointment(id);
        flash.success(copy.appointmentCancelledToast);
        await onChanged();
      } catch (e) {
        flash.error(e instanceof Error ? e.message : 'Falha ao cancelar.');
      }
    });
  }

  const showAgendaSkeleton = loading || agendaBusy;

  return (
    <div className="health-day-agenda">
      {!hideStatsBar && !showAgendaSkeleton ? <AgendaStatsBar stats={stats} /> : null}
      {showAgendaSkeleton ? (
        <>
          {agendaBusy && !loading ? (
            <p className="health-day-agenda-skeleton-hint" aria-live="polite">
              {refreshing ? copy.healthAgendaRefreshing : copy.healthAgendaActionPending}
            </p>
          ) : null}
          <HealthDayAgendaSkeleton />
        </>
      ) : (
      <div className="health-day-hour-grid" aria-label="Agenda hora a hora">
        {hourBlocks.map((block) => (
          <section
            key={block.hour}
            className={
              block.condensed
                ? 'health-day-hour-block is-condensed'
                : 'health-day-hour-block'
            }
          >
            <h4 className="health-day-hour-label">{block.rangeLabel}</h4>
            <ul className="health-day-hour-segments">
              {block.items.map((item) => {
                const bookClickable = isRowBookSlotClickable(
                  item,
                  canBookAppointments && Boolean(onBookSlot),
                );
                const openRowHint =
                  item.kind === 'open_window' ? copy.dayOpenWindowBookSubline : undefined;
                return (
                  <li
                    key={item.id}
                    className={`${timelineRowClass(date, item)} health-day-timeline-item--in-hour-block${block.condensed ? ' is-condensed' : ''}${bookClickable ? ' is-bookable' : ''}${item.kind === 'open_window' ? ' health-day-timeline-item-open_window--badge-only' : ''}`}
                    title={openRowHint ?? (bookClickable ? bookSlotRowHint() : undefined)}
                    tabIndex={bookClickable ? 0 : undefined}
                    role={bookClickable ? 'button' : undefined}
                    onClick={
                      bookClickable && onBookSlot
                        ? () => emitBookSlot(item, onBookSlot)
                        : undefined
                    }
                    onKeyDown={
                      bookClickable && onBookSlot
                        ? (ev) => {
                            if (ev.key === 'Enter' || ev.key === ' ') {
                              ev.preventDefault();
                              emitBookSlot(item, onBookSlot);
                            }
                          }
                        : undefined
                    }
                  >
                    <HealthTimelineRow
                      date={date}
                      item={item}
                      hour={block.hour}
                      inHourBlock
                    canCancel={canCancelAppointments}
                    canManageSlots={canManageSlots}
                    onCancel={onCancel}
                    onAttendanceChanged={() => runWithAgendaBusy(async () => { await onChanged(); })}
                    onBlockSlot={onBlockSlot}
                      onAddSlotToGrade={onAddSlotToGrade}
                      onRescheduleAppointment={
                        canCancelAppointments
                          ? (appt) => setRescheduleAppointment(appt)
                          : undefined
                      }
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      )}
      {rescheduleAppointment ? (
        <HealthAppointmentRescheduleModal
          open
          unitId={unitId}
          appointmentId={rescheduleAppointment.id}
          patientName={rescheduleAppointment.patientName}
          currentDate={rescheduleAppointment.date}
          currentStartTime={rescheduleAppointment.startTime}
          currentEndTime={rescheduleAppointment.endTime}
          onClose={() => setRescheduleAppointment(null)}
          onSaved={async () => {
            await runWithAgendaBusy(async () => {
              await onChanged();
            });
          }}
        />
      ) : null}
    </div>
  );
}

export function AgendaStatsBar({ stats }: { stats: ReturnType<typeof healthDayTimelineStats> }) {
  const chips: { key: string; label: string }[] = [];
  if (stats.slots > 0) {
    chips.push({
      key: 'slots',
      label: `${stats.slots} na grade`,
    });
  }
  if (stats.appointments > 0) {
    chips.push({ key: 'appt', label: `${stats.appointments} consulta${stats.appointments === 1 ? '' : 's'}` });
  }
  if (stats.external > 0) {
    chips.push({ key: 'ext', label: `${stats.external} no Google` });
  }
  if (stats.open > 0) {
    chips.push({
      key: 'open',
      label: `${stats.open} faixa${stats.open === 1 ? '' : 's'} livre${stats.open === 1 ? '' : 's'} (sem slot na grade)`,
    });
  }
  if (chips.length === 0) return null;
  return (
    <h3 className="health-day-agenda-stats" aria-label="Resumo do dia">
      {chips.map((chip) => (
        <span key={chip.key} className="health-day-agenda-stat-chip">
          {chip.label}
        </span>
      ))}
    </h3>
  );
}

function emitMarkFree(
  item: HealthDayTimelineItem,
  onMarkSlot: (ref: HealthDaySlotRef) => void,
) {
  if (item.kind !== 'slot') return;
  const slot = item.row;
  const isExtra = Boolean(slot.overrideId && !slot.slotTemplateId);
  const msg = isExtra ? copy.dayExtraSlotRemoveConfirm : copy.daySlotBlockConfirm;
  if (!window.confirm(msg)) return;
  onMarkSlot(
    isExtra
      ? { overrideId: slot.overrideId, occurrenceKey: slot.occurrenceKey }
      : {
          slotTemplateId: slot.slotTemplateId,
          overrideId: slot.overrideId,
          occurrenceKey: slot.occurrenceKey,
        },
  );
}

function isRowBookSlotClickable(
  item: HealthDayTimelineItem,
  canBook: boolean,
): boolean {
  if (!canBook) return false;
  if (item.kind !== 'slot') return false;
  if (item.blockedByExternal) return false;
  if (item.row.booked > 0 || item.row.healthBookings?.length) return false;
  return Boolean(item.row.slotTemplateId || item.row.overrideId);
}

function bookSlotRowHint(): string {
  const hint = copy.daySlotBookRowHint?.trim();
  return hint || 'Agendar consulta neste horário';
}

function emitBookSlot(
  item: HealthDayTimelineItem,
  onBookSlot: (slot: HealthDayBookableSlot) => void,
) {
  if (item.kind !== 'slot') return;
  const slot = item.row;
  onBookSlot({
    startTime: item.startTime,
    endTime: item.endTime,
    modality: slot.modality,
    openWindow: false,
  });
}

function timelineRowClass(date: string, item: HealthDayTimelineItem): string {
  const phase = slotTimePhase(date, item.startTime, item.endTime);
  const blocked =
    item.kind === 'external_busy' ||
    (item.kind === 'slot' && Boolean(item.blockedByExternal));
  return [
    'health-day-timeline-item',
    `health-day-timeline-item-${item.kind}`,
    blocked ? 'health-day-timeline-item-blocked' : '',
    phase === 'now' ? 'is-now' : '',
    phase === 'past' ? 'is-past' : '',
  ]
    .filter(Boolean)
    .join(' ');
}

function hourBlockStartLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function hourBlockEndLabel(hour: number): string {
  if (hour === 23) return '00:00';
  return `${String(hour + 1).padStart(2, '0')}:00`;
}

function itemFillsHourBlock(item: HealthDayTimelineItem, hour: number): boolean {
  if (item.kind === 'external_busy' && item.allDay) return hour === 0;
  return (
    item.startTime === hourBlockStartLabel(hour) && item.endTime === hourBlockEndLabel(hour)
  );
}

function itemSegmentTimeLabel(item: HealthDayTimelineItem): string {
  if (item.kind === 'external_busy' && item.allDay) return 'Dia inteiro';
  if (item.kind === 'external_busy' && !item.endTime) return item.startTime;
  return `${item.startTime}–${item.endTime}`;
}

function HourSegmentTimeMeta({
  item,
  hour,
  inHourBlock,
}: {
  item: HealthDayTimelineItem;
  hour: number;
  inHourBlock: boolean;
}) {
  if (!inHourBlock || itemFillsHourBlock(item, hour)) return null;
  return (
    <span className="health-day-timeline-meta health-day-timeline-segment-time">
      {itemSegmentTimeLabel(item)}{' '}
    </span>
  );
}

function NowBadge({
  date,
  item,
  inHourBlock,
}: {
  date: string;
  item: HealthDayTimelineItem;
  inHourBlock: boolean;
}) {
  const phase = slotTimePhase(date, item.startTime, item.endTime);
  if (phase !== 'now') return null;
  return (
    <span
      className={`modality-day-overview-now-badge${inHourBlock ? ' health-day-timeline-now-inline' : ''}`}
    >
      Agora
    </span>
  );
}

function TimelineTimeColumn({
  date,
  item,
  inHourBlock,
  children,
}: {
  date: string;
  item: HealthDayTimelineItem;
  inHourBlock: boolean;
  children: ReactNode;
}) {
  if (inHourBlock) return null;
  return (
    <div className="health-day-timeline-time">
      <span className="health-day-timeline-time-range">{children}</span>
      <NowBadge date={date} item={item} inHourBlock={false} />
    </div>
  );
}

function HealthTimelineRow({
  date,
  item,
  hour = 0,
  inHourBlock = false,
  canCancel,
  canManageSlots,
  onCancel,
  onAttendanceChanged,
  onBlockSlot,
  onAddSlotToGrade,
  onRescheduleAppointment,
}: {
  date: string;
  item: HealthDayTimelineItem;
  hour?: number;
  inHourBlock?: boolean;
  canCancel: boolean;
  canManageSlots: boolean;
  onCancel: (id: string, paid?: boolean) => void;
  onAttendanceChanged: () => void | Promise<void>;
  onBlockSlot: (ref: HealthDaySlotRef) => void;
  onAddSlotToGrade?: (range: { startTime: string; endTime: string }) => void;
  onRescheduleAppointment?: (appt: {
    id: string;
    patientName: string;
    date: string;
    startTime: string;
    endTime: string;
  }) => void;
}) {
  const phase = slotTimePhase(date, item.startTime, item.endTime);

  if (item.kind === 'slot') {
    const slot = item.row;
    const externalBlock = item.blockedByExternal;
    const healthBooking = slot.healthBookings?.[0];
    const hasBooking = slot.booked > 0;

    if (healthBooking && !externalBlock) {
      return (
        <>
          <TimelineTimeColumn date={date} item={item} inHourBlock={inHourBlock}>
            {item.startTime}–{item.endTime}
          </TimelineTimeColumn>
          <TimelineStatus kind="appointment" showNow={phase === 'now' && inHourBlock} />
          <div className="health-day-timeline-body">
            <p className="health-day-timeline-title">
              <HourSegmentTimeMeta item={item} hour={hour} inHourBlock={inHourBlock} />
              <strong>{healthBooking.patientName}</strong>
              {healthBooking.specialty ? (
                <span className="health-day-timeline-meta"> · {healthBooking.specialty}</span>
              ) : (
                <span className="health-day-timeline-meta"> · {slot.modality}</span>
              )}
            </p>
            {slot.instructorName ? (
              <p className="health-day-timeline-sub health-day-timeline-sub--muted">
                {slot.modality}
                {' · '}
                {slot.instructorName}
              </p>
            ) : null}
            <AppointmentAttendanceControls
              appointmentId={healthBooking.appointmentId}
              patientName={healthBooking.patientName}
              attendance={healthBooking.attendance}
              onConfirmed={onAttendanceChanged}
            />
          </div>
          {canCancel && !attendanceIsFinal(healthBooking.attendance) ? (
            <AppointmentOperatorActions
              onReschedule={
                onRescheduleAppointment
                  ? () =>
                      onRescheduleAppointment({
                        id: healthBooking.appointmentId,
                        patientName: healthBooking.patientName,
                        date,
                        startTime: item.startTime,
                        endTime: item.endTime,
                      })
                  : undefined
              }
              onCancel={() =>
                void onCancel(healthBooking.appointmentId, healthBooking.attendance?.paid === true)
              }
            />
          ) : null}
        </>
      );
    }

    return (
      <>
        <TimelineTimeColumn date={date} item={item} inHourBlock={inHourBlock}>
          {item.startTime}–{item.endTime}
        </TimelineTimeColumn>
        {externalBlock ? (
          <TimelineStatus
            kind="blocked"
            source={externalBlock.source}
            showNow={phase === 'now' && inHourBlock}
          />
        ) : (
          <TimelineStatus kind="slot" showNow={phase === 'now' && inHourBlock} />
        )}
        <div className="health-day-timeline-body">
          <p className="health-day-timeline-title">
            <HourSegmentTimeMeta item={item} hour={hour} inHourBlock={inHourBlock} />
            <strong>{slot.modality}</strong>
            {slot.instructorName ? (
              <span className="health-day-timeline-meta"> · {slot.instructorName}</span>
            ) : null}
          </p>
          {externalBlock ? (
            <ExternalBusyDetails
              label={externalBlock.label}
              description={externalBlock.description}
              location={externalBlock.location}
            />
          ) : (
            <SlotOccupancyLine slot={slot} date={date} />
          )}
        </div>
        {canManageSlots && !externalBlock && (slot.slotTemplateId || slot.overrideId) ? (
          <SlotOperatorActions
            blockDisabled={hasBooking}
            blockDisabledTitle={hasBooking ? copy.daySlotBlockWhenBooked : undefined}
            blockVisual="release-from-grade"
            onBlock={() => {
              if (hasBooking) return;
              emitMarkFree(item, onBlockSlot);
            }}
          />
        ) : null}
      </>
    );
  }

  if (item.kind === 'open_window') {
    return (
      <>
        {!inHourBlock ? (
          <TimelineTimeColumn date={date} item={item} inHourBlock={inHourBlock}>
            {item.startTime}–{item.endTime}
          </TimelineTimeColumn>
        ) : null}
        <TimelineStatus kind="open" showNow={phase === 'now' && inHourBlock} />
        {inHourBlock ? null : (
          <div className="health-day-timeline-body">
            <p className="health-day-timeline-title">
              <HourSegmentTimeMeta item={item} hour={hour} inHourBlock={inHourBlock} />
              <span className="health-day-timeline-meta">{copy.dayOpenWindowHint}</span>
            </p>
          </div>
        )}
        {canManageSlots && onAddSlotToGrade ? (
          <SlotOperatorActions
            onBlock={() =>
              onAddSlotToGrade({
                startTime: item.startTime,
                endTime: item.endTime,
              })
            }
            blockActionLabel={copy.dayOpenWindowCreateSlot}
            blockVisual="add-to-grade"
          />
        ) : null}
      </>
    );
  }

  if (item.kind === 'appointment') {
    return (
      <>
        <TimelineTimeColumn date={date} item={item} inHourBlock={inHourBlock}>
          {item.startTime}–{item.endTime}
        </TimelineTimeColumn>
        <TimelineStatus kind="appointment" showNow={phase === 'now' && inHourBlock} />
        <div className="health-day-timeline-body">
          <p className="health-day-timeline-title">
            <HourSegmentTimeMeta item={item} hour={hour} inHourBlock={inHourBlock} />
            <strong>{item.patientName}</strong>
            {item.specialty ? (
              <span className="health-day-timeline-meta"> · {item.specialty}</span>
            ) : null}
          </p>
          <AppointmentAttendanceControls
            appointmentId={item.appointmentId}
            patientName={item.patientName}
            attendance={item.attendance}
            onConfirmed={onAttendanceChanged}
          />
        </div>
        {canCancel && !attendanceIsFinal(item.attendance) ? (
          <AppointmentOperatorActions
            onReschedule={
              onRescheduleAppointment
                ? () =>
                    onRescheduleAppointment({
                      id: item.appointmentId,
                      patientName: item.patientName,
                      date,
                      startTime: item.startTime,
                      endTime: item.endTime,
                    })
                : undefined
            }
            onCancel={() => void onCancel(item.appointmentId, item.attendance?.paid === true)}
          />
        ) : null}
      </>
    );
  }

  const timeLabel =
    item.kind === 'external_busy' && item.allDay
      ? item.startTime
      : `${item.startTime}–${item.endTime}`;

  return (
    <>
      <TimelineTimeColumn date={date} item={item} inHourBlock={inHourBlock}>
        {timeLabel}
      </TimelineTimeColumn>
      <TimelineStatus kind="blocked" source={item.source} showNow={phase === 'now' && inHourBlock} />
      <div className="health-day-timeline-body">
        <p className="health-day-timeline-title">
          <HourSegmentTimeMeta item={item} hour={hour} inHourBlock={inHourBlock} />
          <strong>{item.label}</strong>
        </p>
        <ExternalBusyDetails
          label={item.label}
          description={item.description}
          location={item.location}
        />
      </div>
    </>
  );
}

function ExternalBusyDetails({
  label,
  description,
  location,
}: {
  label: string;
  description?: string | null;
  location?: string | null;
}) {
  const desc = description?.trim() ?? '';
  const loc = location?.trim() ?? '';
  if (!desc && !loc) {
    return (
      <p className="health-day-timeline-sub health-day-timeline-sub--muted">
        {label.trim() && label !== 'Sem título'
          ? copy.daySlotExternalFromCalendar
          : copy.daySlotExternalAutoBlock}
      </p>
    );
  }
  return (
    <>
      {loc ? (
        <p className="health-day-timeline-sub">
          <span className="health-day-timeline-meta">{copy.daySlotExternalLocation}: </span>
          {loc}
        </p>
      ) : null}
      {desc ? (
        <p className="health-day-timeline-sub health-day-timeline-sub--prewrap">{desc}</p>
      ) : null}
    </>
  );
}

function SlotOccupancyLine({ slot, date }: { slot: DaySlotRow; date: string }) {
  const summary = daySlotReservationsSummary(slot, date);
  const freeLabel =
    copy.daySlotBookSubline ?? 'Na grade — clique na linha para agendar consulta';
  return (
    <p className="health-day-timeline-sub">
      {slot.booked > 0 ? summary : freeLabel}
      {slot.booked > 0 ? (
        <span className="health-day-timeline-meta"> · {daySlotOccupancyLabel(slot)}</span>
      ) : null}
    </p>
  );
}

function TimelineStatus({
  kind,
  source,
  showNow = false,
}: {
  kind: 'slot' | 'appointment' | 'blocked' | 'open';
  source?: 'google' | 'ical';
  showNow?: boolean;
}) {
  const label =
    kind === 'slot'
      ? 'Grade'
      : kind === 'appointment'
        ? 'Consulta'
        : kind === 'open'
          ? copy.dayOpenWindowBadge
          : copy.daySlotBlockedBadge;
  const badgeClass =
    kind === 'slot'
      ? 'health-day-timeline-badge-slot'
      : kind === 'appointment'
        ? 'health-day-timeline-badge-appointment'
        : kind === 'open'
          ? 'health-day-timeline-badge-open'
          : 'health-day-timeline-badge-blocked';
  const sourceLabel =
    source === 'google' ? 'Google' : source === 'ical' ? 'iCal' : null;

  return (
    <div className="health-day-timeline-status">
      <span className={`health-day-timeline-badge ${badgeClass}`}>{label}</span>
      {showNow ? (
        <span className="modality-day-overview-now-badge health-day-timeline-now-inline">Agora</span>
      ) : null}
      {kind === 'blocked' && sourceLabel ? (
        <span className="health-day-timeline-source">{sourceLabel}</span>
      ) : null}
    </div>
  );
}

function SlotOperatorActions({
  onBlock,
  onUnblock,
  blockDisabled = false,
  blockDisabledTitle,
  blockActionLabel,
  blockVisual = 'release-from-grade',
}: {
  onBlock?: () => void;
  onUnblock?: () => void;
  blockDisabled?: boolean;
  blockDisabledTitle?: string;
  /** Rótulo da ação de inclusão (faixa livre → grade do dia). */
  blockActionLabel?: string;
  blockVisual?: 'add-to-grade' | 'release-from-grade';
}) {
  if (!onBlock && !onUnblock) return null;
  return (
    <div className="health-day-timeline-actions" role="group" aria-label="Ações do horário">
      {onUnblock ? (
        <button
          type="button"
          className="health-day-timeline-icon-btn"
          aria-label={copy.daySlotUnblock}
          title={copy.daySlotUnblock}
          onClick={(ev) => {
            ev.stopPropagation();
            onUnblock();
          }}
        >
          <IconUnlockSlot aria-hidden />
        </button>
      ) : null}
      {onBlock ? (
        <button
          type="button"
          className={
            blockVisual === 'add-to-grade'
              ? 'health-day-timeline-icon-btn health-day-timeline-icon-btn--open-slot'
              : 'health-day-timeline-icon-btn health-day-timeline-icon-btn--release-slot'
          }
          disabled={blockDisabled}
          aria-label={
            blockVisual === 'add-to-grade'
              ? (blockActionLabel ?? copy.dayOpenWindowCreateSlot)
              : copy.daySlotBlock
          }
          title={
            blockDisabledTitle ??
            (blockVisual === 'add-to-grade'
              ? (blockActionLabel ?? copy.dayOpenWindowCreateSlot)
              : copy.daySlotBlock)
          }
          onClick={(ev) => {
            ev.stopPropagation();
            onBlock();
          }}
        >
          {blockVisual === 'add-to-grade' ? <IconBookOpenSlot /> : <IconReleaseFromGrade />}
        </button>
      ) : null}
    </div>
  );
}

function AppointmentOperatorActions({
  onReschedule,
  onCancel,
}: {
  onReschedule?: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="health-day-timeline-actions" role="group" aria-label="Ações da consulta">
      {onReschedule ? (
        <button
          type="button"
          className="health-day-timeline-icon-btn"
          aria-label={copy.appointmentRescheduleButton}
          title={copy.appointmentRescheduleButton}
          onClick={(ev) => {
            ev.stopPropagation();
            onReschedule();
          }}
        >
          <IconReschedule aria-hidden />
        </button>
      ) : null}
      <button
        type="button"
        className="health-day-timeline-icon-btn health-day-timeline-icon-btn--danger"
        aria-label="Cancelar consulta"
        title="Cancelar"
        onClick={(ev) => {
          ev.stopPropagation();
          onCancel();
        }}
      >
        <IconCancelAppointment aria-hidden />
      </button>
    </div>
  );
}

function IconReschedule(props: { 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
      <path d="M12 14v4M10 16h4" strokeLinecap="round" />
    </svg>
  );
}

function IconCancelAppointment(props: { 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 8.5l7 7M15.5 8.5l-7 7" strokeLinecap="round" />
    </svg>
  );
}

function IconUnlockSlot(props: { 'aria-hidden'?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" {...props}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 7.5-1" strokeLinecap="round" />
    </svg>
  );
}

function IconBookOpenSlot() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M12 9v6M9 12h6" strokeLinecap="round" />
    </svg>
  );
}

/** Tirar o horário da grade e voltar a faixa livre. */
function IconReleaseFromGrade() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M8 12h8" strokeLinecap="round" />
    </svg>
  );
}