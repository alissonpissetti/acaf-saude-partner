import type { BlockedDaySlot, DaySlotRow } from './modalityOccurrences';
import type { HealthCalendarEvent } from '../api/healthCalendar';
import {
  activeHealthAppointments,
  attendanceFromEvent,
  type HealthAppointmentAttendance,
  blockedSlotCoveredByAppointment,
  shouldShowStandaloneAppointment,
} from './healthSlotBookings';

type TimeInterval = { startMs: number; endMs: number };

export type HealthDayTimelineItem =
  | {
      id: string;
      kind: 'slot';
      startTime: string;
      endTime: string;
      row: DaySlotRow;
      sortMs: number;
      blockedByExternal?: {
        label: string;
        description?: string | null;
        location?: string | null;
        source: 'google' | 'ical';
      };
    }
  | {
      id: string;
      kind: 'appointment';
      startTime: string;
      endTime: string;
      patientName: string;
      specialty: string;
      appointmentId: string;
      attendance?: HealthAppointmentAttendance;
      sortMs: number;
    }
  | {
      id: string;
      kind: 'external_busy';
      startTime: string;
      endTime: string;
      label: string;
      description?: string | null;
      location?: string | null;
      source: 'google' | 'ical';
      sortMs: number;
      allDay?: boolean;
    }
  | {
      id: string;
      kind: 'open_window';
      startTime: string;
      endTime: string;
      sortMs: number;
      /** Horário que existia na grade semanal e foi marcado como livre neste dia. */
      cancelledSlot?: BlockedDaySlot;
    };

const DEFAULT_DAY_VIEW_START = '06:00';
const DEFAULT_DAY_VIEW_END = '22:00';
const MIN_OPEN_WINDOW_MINUTES = 10;

function calendarDayBoundsMs(date: string): { startMs: number; endMs: number } {
  const startMs = new Date(`${date}T00:00:00-03:00`).getTime();
  return { startMs, endMs: startMs + 86400000 };
}

function isoOverlapsCalendarDay(date: string, isoStart: string, isoEnd: string): boolean {
  const { startMs, endMs } = calendarDayBoundsMs(date);
  const a0 = new Date(isoStart).getTime();
  const a1 = new Date(isoEnd).getTime();
  return a0 < endMs && a1 > startMs;
}

function externalCoversFullCalendarDay(date: string, isoStart: string, isoEnd: string): boolean {
  const { startMs, endMs } = calendarDayBoundsMs(date);
  const a0 = new Date(isoStart).getTime();
  const a1 = new Date(isoEnd).getTime();
  return a0 <= startMs + 60_000 && a1 >= endMs - 60_000;
}

function timeInSaoPaulo(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function hmFromMs(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function parseLocalTimeMs(date: string, time: string): number {
  return new Date(`${date}T${time}:00-03:00`).getTime();
}

function clipIsoToDay(date: string, isoStart: string, isoEnd: string): TimeInterval | null {
  const { startMs: dayStart, endMs: dayEnd } = calendarDayBoundsMs(date);
  const startMs = Math.max(new Date(isoStart).getTime(), dayStart);
  const endMs = Math.min(new Date(isoEnd).getTime(), dayEnd);
  if (endMs <= startMs) return null;
  return { startMs, endMs };
}

function localSlotInterval(date: string, startTime: string, endTime: string): TimeInterval {
  return {
    startMs: parseLocalTimeMs(date, startTime),
    endMs: parseLocalTimeMs(date, endTime),
  };
}

function mergeIntervals(intervals: TimeInterval[]): TimeInterval[] {
  if (!intervals.length) return [];
  const sorted = [...intervals].sort((a, b) => a.startMs - b.startMs);
  const out: TimeInterval[] = [sorted[0]!];
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!;
    const last = out[out.length - 1]!;
    if (cur.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, cur.endMs);
    } else {
      out.push({ ...cur });
    }
  }
  return out;
}

function gapsInWindow(window: TimeInterval, occupied: TimeInterval[]): TimeInterval[] {
  const merged = mergeIntervals(occupied);
  const gaps: TimeInterval[] = [];
  let cursor = window.startMs;
  for (const block of merged) {
    if (block.startMs > cursor) {
      gaps.push({ startMs: cursor, endMs: block.startMs });
    }
    cursor = Math.max(cursor, block.endMs);
  }
  if (cursor < window.endMs) {
    gaps.push({ startMs: cursor, endMs: window.endMs });
  }
  return gaps;
}

const MOVLY_GOOGLE_MIRROR_MARKER =
  'Horário de atendimento na agenda Movly (disponível para agendamentos)';

function isMirroredMovlyAvailabilityExternal(
  e: Extract<HealthCalendarEvent, { kind: 'external_busy' }>,
): boolean {
  const desc = e.description?.trim() ?? '';
  if (desc.includes(MOVLY_GOOGLE_MIRROR_MARKER)) return true;
  return /^Atendimento\s*·/i.test(e.label?.trim() ?? '');
}

function externalBusyOnDay(events: HealthCalendarEvent[], date: string) {
  return events.filter(
    (e): e is Extract<HealthCalendarEvent, { kind: 'external_busy' }> =>
      e.kind === 'external_busy' &&
      isoOverlapsCalendarDay(date, e.startAt, e.endAt) &&
      !isMirroredMovlyAvailabilityExternal(e),
  );
}

function slotOverlapsExternalBusy(
  date: string,
  startTime: string,
  endTime: string,
  busy: Extract<HealthCalendarEvent, { kind: 'external_busy' }>,
): boolean {
  const slot = localSlotInterval(date, startTime, endTime);
  const clip = clipIsoToDay(date, busy.startAt, busy.endAt);
  if (!clip) return false;
  return slot.startMs < clip.endMs && slot.endMs > clip.startMs;
}

function externalCoverForSlot(
  date: string,
  startTime: string,
  endTime: string,
  busyList: Extract<HealthCalendarEvent, { kind: 'external_busy' }>[],
) {
  for (const busy of busyList) {
    if (slotOverlapsExternalBusy(date, startTime, endTime, busy)) {
      return {
        label: busy.label,
        description: busy.description ?? null,
        location: busy.location ?? null,
        source: busy.source,
      };
    }
  }
  return undefined;
}

function externalBusyCoveredByGradeSlot(
  date: string,
  busy: Extract<HealthCalendarEvent, { kind: 'external_busy' }>,
  slotRows: DaySlotRow[],
  blockedSlots: BlockedDaySlot[],
): boolean {
  if (externalCoversFullCalendarDay(date, busy.startAt, busy.endAt)) {
    return false;
  }
  const clip = clipIsoToDay(date, busy.startAt, busy.endAt);
  if (!clip) return false;
  const extStart = hmFromMs(clip.startMs);
  const extEnd = hmFromMs(clip.endMs);
  for (const row of slotRows) {
    if (row.startTime === extStart && row.endTime === extEnd) return true;
  }
  for (const block of blockedSlots) {
    if (block.startTime === extStart && block.endTime === extEnd) return true;
  }
  return false;
}

function externalDisplayTimes(
  date: string,
  isoStart: string,
  isoEnd: string,
): { startTime: string; endTime: string; allDay: boolean } {
  if (externalCoversFullCalendarDay(date, isoStart, isoEnd)) {
    return { startTime: 'Dia inteiro', endTime: '', allDay: true };
  }
  const clip = clipIsoToDay(date, isoStart, isoEnd);
  if (!clip) {
    return { startTime: timeInSaoPaulo(isoStart), endTime: timeInSaoPaulo(isoEnd), allDay: false };
  }
  return {
    startTime: hmFromMs(clip.startMs),
    endTime: hmFromMs(clip.endMs),
    allDay: false,
  };
}

function collectOccupiedIntervals(
  date: string,
  slotRows: DaySlotRow[],
  blockedSlots: BlockedDaySlot[],
  events: HealthCalendarEvent[],
  externals: Extract<HealthCalendarEvent, { kind: 'external_busy' }>[],
): TimeInterval[] {
  const intervals: TimeInterval[] = [];

  for (const row of slotRows) {
    intervals.push(localSlotInterval(date, row.startTime, row.endTime));
  }
  for (const block of blockedSlots) {
    intervals.push(localSlotInterval(date, block.startTime, block.endTime));
  }
  for (const busy of externals) {
    const clip = clipIsoToDay(date, busy.startAt, busy.endAt);
    if (clip) intervals.push(clip);
  }
  for (const ev of events) {
    if (ev.kind === 'appointment' && ev.status !== 'cancelled') {
      const clip = clipIsoToDay(date, ev.startAt, ev.endAt);
      if (clip) intervals.push(clip);
    }
  }

  return mergeIntervals(intervals);
}

function resolveDayViewWindow(date: string, occupied: TimeInterval[]): TimeInterval {
  const { startMs: dayStart, endMs: dayEnd } = calendarDayBoundsMs(date);
  let startMs = parseLocalTimeMs(date, DEFAULT_DAY_VIEW_START);
  let endMs = parseLocalTimeMs(date, DEFAULT_DAY_VIEW_END);

  for (const block of occupied) {
    startMs = Math.min(startMs, block.startMs);
    endMs = Math.max(endMs, block.endMs);
  }

  startMs = Math.max(startMs, dayStart);
  endMs = Math.min(Math.max(endMs, startMs + 60 * 60 * 1000), dayEnd);
  return { startMs, endMs };
}

export function buildHealthDayTimeline(
  date: string,
  slotRows: DaySlotRow[],
  blockedSlots: BlockedDaySlot[],
  events: HealthCalendarEvent[],
): HealthDayTimelineItem[] {
  const items: HealthDayTimelineItem[] = [];
  const externals = externalBusyOnDay(events, date);
  const dayAppointments = activeHealthAppointments(events, date);
  const occupied = collectOccupiedIntervals(date, slotRows, blockedSlots, events, externals);
  const viewWindow = resolveDayViewWindow(date, occupied);

  for (const row of slotRows) {
    items.push({
      id: `slot-${row.occurrenceKey}`,
      kind: 'slot',
      startTime: row.startTime,
      endTime: row.endTime,
      row,
      sortMs: parseLocalTimeMs(date, row.startTime),
      blockedByExternal: externalCoverForSlot(date, row.startTime, row.endTime, externals),
    });
  }

  for (const ev of dayAppointments) {
    if (!isoOverlapsCalendarDay(date, ev.startAt, ev.endAt)) continue;
    if (!shouldShowStandaloneAppointment(date, ev, slotRows, dayAppointments)) {
      continue;
    }
    const clip = clipIsoToDay(date, ev.startAt, ev.endAt);
    items.push({
      id: `appt-${ev.id}`,
      kind: 'appointment',
      startTime: clip ? hmFromMs(clip.startMs) : timeInSaoPaulo(ev.startAt),
      endTime: clip ? hmFromMs(clip.endMs) : timeInSaoPaulo(ev.endAt),
      patientName: ev.patientName,
      specialty: ev.specialty,
      appointmentId: ev.id,
      attendance: attendanceFromEvent(ev),
      sortMs: clip?.startMs ?? new Date(ev.startAt).getTime(),
    });
  }

  for (const ev of events) {
    if (ev.kind === 'external_busy' && isoOverlapsCalendarDay(date, ev.startAt, ev.endAt)) {
      if (externalBusyCoveredByGradeSlot(date, ev, slotRows, blockedSlots)) {
        continue;
      }
      const display = externalDisplayTimes(date, ev.startAt, ev.endAt);
      const clip = clipIsoToDay(date, ev.startAt, ev.endAt);
      items.push({
        id: `ext-${ev.id}`,
        kind: 'external_busy',
        startTime: display.startTime,
        endTime: display.endTime,
        label: ev.label,
        description: ev.description ?? null,
        location: ev.location ?? null,
        source: ev.source,
        sortMs: display.allDay
          ? calendarDayBoundsMs(date).startMs
          : (clip?.startMs ?? new Date(ev.startAt).getTime()),
        allDay: display.allDay,
      });
    }
  }

  const minOpenMs = MIN_OPEN_WINDOW_MINUTES * 60 * 1000;
  const openGaps = gapsInWindow(viewWindow, occupied);
  openGaps.forEach((gap, idx) => {
    if (gap.endMs - gap.startMs < minOpenMs) return;
    const startTime = hmFromMs(gap.startMs);
    const endTime = hmFromMs(gap.endMs);
    items.push({
      id: `open-${date}-${idx}-${gap.startMs}`,
      kind: 'open_window',
      startTime,
      endTime,
      sortMs: gap.startMs,
    });
  });

  items.sort((a, b) => a.sortMs - b.sortMs || a.startTime.localeCompare(b.startTime));
  return items;
}

export function healthDayTimelineStats(items: HealthDayTimelineItem[]) {
  let slots = 0;
  let appointments = 0;
  let external = 0;
  let open = 0;
  for (const item of items) {
    if (item.kind === 'slot') slots += 1;
    if (item.kind === 'appointment') appointments += 1;
    if (item.kind === 'external_busy') external += 1;
    if (item.kind === 'open_window') open += 1;
  }
  return { slots, blocked: 0, appointments, external, open };
}

export type HealthDayHourBlock = {
  hour: number;
  rangeLabel: string;
  condensed: boolean;
  items: HealthDayTimelineItem[];
};

function padHour(h: number): string {
  return String(h).padStart(2, '0');
}

function hourRangeLabel(hour: number): string {
  if (hour === 23) return '23:00–00:00';
  return `${padHour(hour)}:00–${padHour(hour + 1)}:00`;
}

function hourWindowMs(date: string, hour: number): TimeInterval {
  const startMs = parseLocalTimeMs(date, `${padHour(hour)}:00`);
  const endMs =
    hour === 23
      ? calendarDayBoundsMs(date).endMs
      : parseLocalTimeMs(date, `${padHour(hour + 1)}:00`);
  return { startMs, endMs };
}

function clipToWindow(interval: TimeInterval, window: TimeInterval): TimeInterval | null {
  const startMs = Math.max(interval.startMs, window.startMs);
  const endMs = Math.min(interval.endMs, window.endMs);
  if (endMs <= startMs) return null;
  return { startMs, endMs };
}

function isHourCondensed(hour: number): boolean {
  return hour < 6 || hour >= 21;
}

function buildHourTimelineItems(
  date: string,
  hour: number,
  slotRows: DaySlotRow[],
  blockedSlots: BlockedDaySlot[],
  events: HealthCalendarEvent[],
  externals: Extract<HealthCalendarEvent, { kind: 'external_busy' }>[],
  dayAppointments: Extract<HealthCalendarEvent, { kind: 'appointment' }>[],
): HealthDayTimelineItem[] {
  const window = hourWindowMs(date, hour);
  let items: HealthDayTimelineItem[] = [];
  const occupied: TimeInterval[] = [];

  const pushOccupied = (interval: TimeInterval) => {
    occupied.push(interval);
  };

  for (const block of blockedSlots) {
    if (blockedSlotCoveredByAppointment(date, block, events)) continue;
    const clip = clipToWindow(localSlotInterval(date, block.startTime, block.endTime), window);
    if (!clip) continue;
    pushOccupied(clip);
  }

  for (const row of slotRows) {
    const clip = clipToWindow(localSlotInterval(date, row.startTime, row.endTime), window);
    if (!clip) continue;
    pushOccupied(clip);
    items.push({
      id: `h${hour}-slot-${row.occurrenceKey}-${clip.startMs}`,
      kind: 'slot',
      startTime: hmFromMs(clip.startMs),
      endTime: hmFromMs(clip.endMs),
      row,
      sortMs: clip.startMs,
      blockedByExternal: externalCoverForSlot(date, row.startTime, row.endTime, externals),
    });
  }

  for (const ev of dayAppointments) {
    if (!shouldShowStandaloneAppointment(date, ev, slotRows, dayAppointments)) continue;
    const clipDay = clipIsoToDay(date, ev.startAt, ev.endAt);
    if (!clipDay) continue;
    const clip = clipToWindow(clipDay, window);
    if (!clip) continue;
    pushOccupied(clip);
    items.push({
      id: `h${hour}-appt-${ev.id}-${clip.startMs}`,
      kind: 'appointment',
      startTime: hmFromMs(clip.startMs),
      endTime: hmFromMs(clip.endMs),
      patientName: ev.patientName,
      specialty: ev.specialty,
      appointmentId: ev.id,
      attendance: attendanceFromEvent(ev),
      sortMs: clip.startMs,
    });
  }

  for (const busy of externals) {
    if (externalBusyCoveredByGradeSlot(date, busy, slotRows, blockedSlots)) {
      continue;
    }
    const clipDay = clipIsoToDay(date, busy.startAt, busy.endAt);
    if (!clipDay) continue;
    const clip = clipToWindow(clipDay, window);
    if (!clip) continue;
    pushOccupied(clip);
    const allDay = externalCoversFullCalendarDay(date, busy.startAt, busy.endAt);
    items.push({
      id: `h${hour}-ext-${busy.id}-${clip.startMs}`,
      kind: 'external_busy',
      startTime: allDay && hour === 0 ? 'Dia inteiro' : hmFromMs(clip.startMs),
      endTime: allDay ? '' : hmFromMs(clip.endMs),
      label: busy.label,
      description: busy.description ?? null,
      location: busy.location ?? null,
      source: busy.source,
      sortMs: clip.startMs,
      allDay: allDay && hour === 0,
    });
  }

  const minOpenMs = isHourCondensed(hour) ? 60_000 : MIN_OPEN_WINDOW_MINUTES * 60_000;
  const gaps = gapsInWindow(window, occupied);
  gaps.forEach((gap, idx) => {
    if (gap.endMs - gap.startMs < minOpenMs) return;
    items.push({
      id: `h${hour}-open-${idx}-${gap.startMs}`,
      kind: 'open_window',
      startTime: hmFromMs(gap.startMs),
      endTime: hmFromMs(gap.endMs),
      sortMs: gap.startMs,
    });
  });

  if (items.length === 0) {
    items.push({
      id: `h${hour}-open-full`,
      kind: 'open_window',
      startTime: hmFromMs(window.startMs),
      endTime: hmFromMs(window.endMs),
      sortMs: window.startMs,
    });
  } else if (items.every((i) => i.kind === 'open_window')) {
    items = [
      {
        id: `h${hour}-open-full`,
        kind: 'open_window',
        startTime: hmFromMs(window.startMs),
        endTime: hmFromMs(window.endMs),
        sortMs: window.startMs,
      },
    ];
  }

  items.sort((a, b) => a.sortMs - b.sortMs || a.startTime.localeCompare(b.startTime));
  return items;
}

/** Grade de 24h (00–23): expediente 06–20 em linhas normais; 00–05 e 21–23 condensadas. */
export function buildHealthDayHourBlocks(
  date: string,
  slotRows: DaySlotRow[],
  blockedSlots: BlockedDaySlot[],
  events: HealthCalendarEvent[],
): HealthDayHourBlock[] {
  const externals = externalBusyOnDay(events, date);
  const dayAppointments = activeHealthAppointments(events, date);
  const blocks: HealthDayHourBlock[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const items = buildHourTimelineItems(
      date,
      hour,
      slotRows,
      blockedSlots,
      events,
      externals,
      dayAppointments,
    );
    blocks.push({
      hour,
      rangeLabel: hourRangeLabel(hour),
      condensed: isHourCondensed(hour),
      items,
    });
  }
  return blocks;
}