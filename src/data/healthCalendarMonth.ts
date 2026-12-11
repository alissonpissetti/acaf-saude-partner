import type { HealthCalendarEvent } from '../api/healthCalendar';

export type HealthMonthDayMarkerKind = 'appointment' | 'slot';

export type HealthMonthDayMarker = {
  time: string;
  label: string;
  kind: HealthMonthDayMarkerKind;
};

function timeHmInSaoPaulo(iso: string): string {
  return new Date(iso).toLocaleTimeString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function dateKeyInSaoPaulo(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
}

function pushMarker(map: Map<string, HealthMonthDayMarker[]>, day: string, marker: HealthMonthDayMarker) {
  const list = map.get(day) ?? [];
  list.push(marker);
  map.set(day, list);
}

function sortMarkers(map: Map<string, HealthMonthDayMarker[]>) {
  for (const list of map.values()) {
    list.sort((a, b) => {
      const kindOrder = a.kind === 'appointment' ? 0 : 1;
      const kindOrderB = b.kind === 'appointment' ? 0 : 1;
      if (kindOrder !== kindOrderB) return kindOrder - kindOrderB;
      return a.time.localeCompare(b.time);
    });
  }
}

/** Consultas + horários de atendimento (slots da grade) para a visão mensal. */
export function healthMonthMarkersByDate(
  events: HealthCalendarEvent[],
): Map<string, HealthMonthDayMarker[]> {
  const map = new Map<string, HealthMonthDayMarker[]>();

  for (const ev of events) {
    if (ev.kind === 'slot') {
      pushMarker(map, ev.occurrenceDate, {
        time: ev.startTime,
        label:
          ev.booked > 0
            ? `${ev.modality} · ${ev.booked}/${ev.capacity}`
            : ev.modality.trim() || 'Atendimento',
        kind: 'slot',
      });
      continue;
    }
    if (ev.kind !== 'appointment' || ev.status === 'cancelled') continue;
    const day = dateKeyInSaoPaulo(ev.startAt);
    pushMarker(map, day, {
      time: timeHmInSaoPaulo(ev.startAt),
      label: ev.patientName.trim() || 'Consulta',
      kind: 'appointment',
    });
  }

  sortMarkers(map);
  return map;
}

export function healthAppointmentsByDate(
  events: HealthCalendarEvent[],
): Map<string, HealthMonthDayMarker[]> {
  const map = new Map<string, HealthMonthDayMarker[]>();
  for (const ev of events) {
    if (ev.kind !== 'appointment' || ev.status === 'cancelled') continue;
    const day = dateKeyInSaoPaulo(ev.startAt);
    pushMarker(map, day, {
      time: timeHmInSaoPaulo(ev.startAt),
      label: ev.patientName.trim() || 'Consulta',
      kind: 'appointment',
    });
  }
  sortMarkers(map);
  return map;
}

export function healthMonthCountsByDate(
  events: HealthCalendarEvent[],
  extraCounts: Map<string, number> = new Map(),
): Map<string, number> {
  const map = new Map<string, number>(extraCounts);
  for (const ev of events) {
    let day: string | null = null;
    if (ev.kind === 'slot') day = ev.occurrenceDate;
    else if (ev.kind === 'appointment' && ev.status !== 'cancelled') day = dateKeyInSaoPaulo(ev.startAt);
    if (!day) continue;
    map.set(day, (map.get(day) ?? 0) + 1);
  }
  return map;
}

export function healthAppointmentCountByDate(events: HealthCalendarEvent[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const ev of events) {
    if (ev.kind !== 'appointment' || ev.status === 'cancelled') continue;
    const day = dateKeyInSaoPaulo(ev.startAt);
    map.set(day, (map.get(day) ?? 0) + 1);
  }
  return map;
}