import type { HealthCalendarEvent } from '../api/healthCalendar';
import type { ModalitySlotOverride, ModalitySlotTemplate } from '../types';
import type { BlockedDaySlot, DaySlotRow, HealthSlotBooking } from './modalityOccurrences';

function parseLocalTimeMs(date: string, time: string): number {
  return new Date(`${date}T${time}:00-03:00`).getTime();
}

function clipIsoToDay(date: string, isoStart: string, isoEnd: string): { startMs: number; endMs: number } | null {
  const dayStart = new Date(`${date}T00:00:00-03:00`).getTime();
  const dayEnd = dayStart + 86400000;
  const startMs = Math.max(new Date(isoStart).getTime(), dayStart);
  const endMs = Math.min(new Date(isoEnd).getTime(), dayEnd);
  if (endMs <= startMs) return null;
  return { startMs, endMs };
}

function appointmentOverlapsSlot(
  date: string,
  row: DaySlotRow,
  appt: Extract<HealthCalendarEvent, { kind: 'appointment' }>,
): boolean {
  const clip = clipIsoToDay(date, appt.startAt, appt.endAt);
  if (!clip) return false;
  const slotStart = parseLocalTimeMs(date, row.startTime);
  const slotEnd = parseLocalTimeMs(date, row.endTime);
  if (clip.startMs === slotStart && clip.endMs === slotEnd) return true;
  return clip.startMs < slotEnd && clip.endMs > slotStart;
}

function pickPrimaryAppointmentForSlot(
  date: string,
  row: DaySlotRow,
  appts: HealthAppt[],
): HealthAppt | null {
  if (!appts.length) return null;
  const slotStart = parseLocalTimeMs(date, row.startTime);
  const slotEnd = parseLocalTimeMs(date, row.endTime);
  const exact = appts.find((a) => {
    const clip = clipIsoToDay(date, a.startAt, a.endAt);
    return clip && clip.startMs === slotStart && clip.endMs === slotEnd;
  });
  if (exact) return exact;
  let best: HealthAppt | null = null;
  let bestSpan = -1;
  for (const a of appts) {
    const clip = clipIsoToDay(date, a.startAt, a.endAt);
    if (!clip) continue;
    const span = clip.endMs - clip.startMs;
    if (span > bestSpan) {
      bestSpan = span;
      best = a;
    }
  }
  return best;
}

export function mergeHealthAppointmentsIntoDaySlots(
  date: string,
  rows: DaySlotRow[],
  events: HealthCalendarEvent[],
): DaySlotRow[] {
  const appts = events.filter(
    (e): e is Extract<HealthCalendarEvent, { kind: 'appointment' }> =>
      e.kind === 'appointment' && e.status !== 'cancelled',
  );
  if (!appts.length) return rows;

  return rows.map((row) => {
    const matched = filterAppointmentsNotContainedInOthers(
      date,
      appts.filter((a) => appointmentOverlapsSlot(date, row, a)),
    );
    if (!matched.length) return row;

    const primary = pickPrimaryAppointmentForSlot(date, row, matched);
    if (!primary) return row;

    const healthBookings: HealthSlotBooking[] = [
      {
        appointmentId: primary.id,
        patientName: primary.patientName,
        specialty: primary.specialty,
        attendance: attendanceFromEvent(primary),
      },
    ];
    const booked = row.booked + 1;
    return {
      ...row,
      booked,
      available: Math.max(0, row.capacity - booked),
      healthBookings,
    };
  });
}

export function appointmentAnchoredToGradeSlot(
  date: string,
  appt: Extract<HealthCalendarEvent, { kind: 'appointment' }>,
  slotRows: DaySlotRow[],
): boolean {
  return slotRows.some((row) => appointmentOverlapsSlot(date, row, appt));
}

type HealthAppt = Extract<HealthCalendarEvent, { kind: 'appointment' }>;

/** Situação do atendimento (check-in por QR / estorno) exibida na agenda. */
export type HealthAppointmentAttendance = {
  status: string;
  paid: boolean;
  startAt: string;
  endAt: string;
  checkInOpensAt?: string;
  checkInClosesAt?: string;
};

export function attendanceFromEvent(ev: HealthAppt): HealthAppointmentAttendance {
  return {
    status: ev.status,
    paid: ev.paid === true,
    startAt: ev.startAt,
    endAt: ev.endAt,
    checkInOpensAt: ev.checkInOpensAt,
    checkInClosesAt: ev.checkInClosesAt,
  };
}

export function activeHealthAppointments(
  events: HealthCalendarEvent[],
  date: string,
): HealthAppt[] {
  return events.filter((e): e is HealthAppt => {
    if (e.kind !== 'appointment' || e.status === 'cancelled') return false;
    const clip = clipIsoToDay(date, e.startAt, e.endAt);
    return clip !== null;
  });
}

/** Consulta totalmente dentro de outra no mesmo dia (ex.: 09:10–09:40 dentro de 09:00–10:00). */
export function isAppointmentContainedInAnother(
  date: string,
  appt: HealthAppt,
  others: HealthAppt[],
): boolean {
  const clip = clipIsoToDay(date, appt.startAt, appt.endAt);
  if (!clip) return false;
  for (const other of others) {
    if (other.id === appt.id) continue;
    const otherClip = clipIsoToDay(date, other.startAt, other.endAt);
    if (!otherClip) continue;
    const inside =
      otherClip.startMs <= clip.startMs &&
      otherClip.endMs >= clip.endMs &&
      (otherClip.startMs < clip.startMs || otherClip.endMs > clip.endMs);
    if (inside) return true;
  }
  return false;
}

export function filterAppointmentsNotContainedInOthers(
  date: string,
  appts: HealthAppt[],
): HealthAppt[] {
  return appts.filter((appt) => !isAppointmentContainedInAnother(date, appt, appts));
}

/** Evita linha duplicada: já na grade ou englobada por outra consulta. */
export function shouldShowStandaloneAppointment(
  date: string,
  appt: HealthAppt,
  slotRows: DaySlotRow[],
  dayAppointments: HealthAppt[],
): boolean {
  if (
    slotRows.some((row) =>
      row.healthBookings?.some((b) => b.appointmentId === appt.id),
    )
  ) {
    return false;
  }
  if (appointmentAnchoredToGradeSlot(date, appt, slotRows)) {
    return false;
  }
  if (isAppointmentContainedInAnother(date, appt, dayAppointments)) {
    return false;
  }
  for (const row of slotRows) {
    if (!row.healthBookings?.length) continue;
    const primaryId = row.healthBookings[0]?.appointmentId;
    if (primaryId === appt.id) continue;
    const primary = dayAppointments.find((a) => a.id === primaryId);
    if (!primary) continue;
    if (isAppointmentContainedInAnother(date, appt, [primary])) {
      return false;
    }
    if (appointmentOverlapsSlot(date, row, appt) && appointmentOverlapsSlot(date, row, primary)) {
      return false;
    }
  }
  return true;
}

/** Bloqueio fantasma (ex.: sync Google) quando já existe consulta no mesmo horário. */
/** Cancel de grade criado pelo sync Google enquanto há consulta — não deve bloquear a linha. */
export function overridesWithoutPhantomCancelBlocks(
  viewDate: string,
  templates: ModalitySlotTemplate[],
  overrides: ModalitySlotOverride[],
  events: HealthCalendarEvent[],
): ModalitySlotOverride[] {
  return overrides.filter((o) => {
    if (o.kind !== 'cancel' || o.date !== viewDate || !o.slotTemplateId) return true;
    const template = templates.find((t) => t.id === o.slotTemplateId);
    if (!template) return true;
    const patch = overrides.find(
      (p) => p.kind === 'patch' && p.date === viewDate && p.slotTemplateId === o.slotTemplateId,
    );
    const block: BlockedDaySlot = {
      slotTemplateId: o.slotTemplateId,
      occurrenceDate: viewDate,
      startTime: patch?.startTime ?? template.startTime,
      endTime: patch?.endTime ?? template.endTime,
      modality: o.modality,
      instructorName: o.instructorName ?? template.instructorName,
    };
    return !blockedSlotCoveredByAppointment(viewDate, block, events);
  });
}

export function blockedSlotCoveredByAppointment(
  date: string,
  block: BlockedDaySlot,
  events: HealthCalendarEvent[],
): boolean {
  const blockStart = parseLocalTimeMs(date, block.startTime);
  const blockEnd = parseLocalTimeMs(date, block.endTime);
  for (const ev of events) {
    if (ev.kind !== 'appointment' || ev.status === 'cancelled') continue;
    const clip = clipIsoToDay(date, ev.startAt, ev.endAt);
    if (!clip) continue;
    if (clip.startMs < blockEnd && clip.endMs > blockStart) return true;
  }
  return false;
}