import { getPartnerToken } from './auth';
import { apiUrl, parseApiError } from './http';

export type HealthCalendarConnection = {
  id: string;
  provider: 'google' | 'ical_url';
  status: string;
  lastSyncedAt: string | null;
  lastError: string | null;
  showEventTitles: boolean;
  googleRemindersEnabled?: boolean;
  googleReminderMinutes?: number;
  googleCalendarId: string | null;
  googleAccountEmail: string | null;
  isPrimaryGoogle?: boolean;
};

export type HealthCalendarEvent =
  | {
      kind: 'slot';
      occurrenceDate: string;
      startTime: string;
      endTime: string;
      modality: string;
      capacity: number;
      booked: number;
    }
  | {
      kind: 'appointment';
      id: string;
      startAt: string;
      endAt: string;
      patientName: string;
      specialty: string;
      /** confirmed | checked_in | no_show | cancelled */
      status: string;
      /** Consulta paga no app (estorno automático se não houver check-in). */
      paid?: boolean;
      /** Janela de leitura do QR (1 h antes do início até 1 h após o fim). */
      checkInOpensAt?: string;
      checkInClosesAt?: string;
    }
  | {
      kind: 'external_busy';
      id: string;
      startAt: string;
      endAt: string;
      label: string;
      description?: string | null;
      location?: string | null;
      source: 'google' | 'ical';
    };

export type HealthPatientSearchItem =
  | {
      kind: 'platform_user';
      userId: string;
      name: string;
      email: string;
      cpf: string | null;
      phone: string | null;
    }
  | {
      kind: 'prior_contact';
      name: string;
      phone: string | null;
      email: string | null;
      cpf: string | null;
      patientUserId: string | null;
      lastSeenAt: string;
    };

export type HealthFreeSlot = {
  occurrenceDate: string;
  startTime: string;
  endTime: string;
  modality: string;
  slotTemplateId?: string;
  overrideId?: string;
};

function authHeaders(): HeadersInit {
  const token = getPartnerToken();
  return {
    Authorization: token ? `Bearer ${token}` : '',
    'Content-Type': 'application/json',
  };
}

export async function fetchHealthCalendarConnections(): Promise<HealthCalendarConnection[]> {
  const res = await fetch(apiUrl('/api/partner/health/calendar/connections'), {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível carregar calendários.'));
  return res.json() as Promise<HealthCalendarConnection[]>;
}

export async function startGoogleCalendarOAuth(): Promise<{ url: string }> {
  const res = await fetch(apiUrl('/api/partner/health/calendar/connections/google/start'), {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível iniciar Google Agenda.'));
  return res.json() as Promise<{ url: string }>;
}

export async function addIcalCalendarConnection(icalUrl: string): Promise<{ id: string }> {
  const res = await fetch(apiUrl('/api/partner/health/calendar/connections/ical'), {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ icalUrl }),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível salvar o link iCal.'));
  return res.json() as Promise<{ id: string }>;
}

export async function syncHealthCalendarConnection(connectionId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/partner/health/calendar/connections/${connectionId}/sync`), {
    method: 'POST',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Falha ao sincronizar calendário.'));
}

export async function updateGoogleCalendarReminders(
  connectionId: string,
  body: { enabled?: boolean; minutesBefore?: number },
): Promise<{ googleRemindersEnabled: boolean; googleReminderMinutes: number }> {
  const res = await fetch(
    apiUrl(`/api/partner/health/calendar/connections/${connectionId}/google-reminders`),
    { method: 'PATCH', headers: authHeaders(), body: JSON.stringify(body) },
  );
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível salvar os lembretes.'));
  return res.json() as Promise<{ googleRemindersEnabled: boolean; googleReminderMinutes: number }>;
}

export async function deleteHealthCalendarConnection(connectionId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/partner/health/calendar/connections/${connectionId}`), {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível desconectar.'));
}

export async function fetchHealthCalendarEvents(
  unitId: string,
  from: string,
  to: string,
  options?: { syncDay?: string },
): Promise<HealthCalendarEvent[]> {
  const q = new URLSearchParams({ from, to });
  const day = options?.syncDay?.trim();
  if (day && /^\d{4}-\d{2}-\d{2}$/.test(day)) q.set('syncDay', day);
  const res = await fetch(
    apiUrl(`/api/partner/health/calendar/units/${unitId}/calendar-events?${q}`),
    { headers: authHeaders() },
  );
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível carregar eventos da agenda.'));
  return res.json() as Promise<HealthCalendarEvent[]>;
}

export async function syncHealthCalendarSlotToGoogle(
  unitId: string,
  occurrenceDate: string,
  slotTemplateId: string,
): Promise<{ action: string; googleSynced: boolean }> {
  const res = await fetch(apiUrl(`/api/units/${unitId}/modality-slot-google-sync`), {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ occurrenceDate, slotTemplateId }),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Não foi possível atualizar o Google Agenda.'));
  }
  return res.json() as Promise<{ action: string; googleSynced: boolean }>;
}

export async function searchHealthPatients(
  unitId: string,
  q: string,
): Promise<HealthPatientSearchItem[]> {
  const params = new URLSearchParams({ q: q.trim() });
  const res = await fetch(
    apiUrl(`/api/partner/health/calendar/units/${unitId}/patient-search?${params}`),
    { headers: authHeaders() },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Não foi possível buscar pacientes.'));
  }
  const data = (await res.json()) as { items?: HealthPatientSearchItem[] };
  return data.items ?? [];
}

export async function fetchHealthAvailability(
  unitId: string,
  from: string,
  to: string,
  opts?: { excludeAppointmentId?: string },
): Promise<HealthFreeSlot[]> {
  const q = new URLSearchParams({ from, to });
  if (opts?.excludeAppointmentId) {
    q.set('excludeAppointmentId', opts.excludeAppointmentId);
  }
  const res = await fetch(
    apiUrl(`/api/partner/health/calendar/units/${unitId}/availability?${q}`),
    { headers: authHeaders() },
  );
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível carregar horários livres.'));
  const data = (await res.json()) as { slots: HealthFreeSlot[] };
  return data.slots ?? [];
}

export async function createHealthAppointment(
  unitId: string,
  body: {
    startAt: string;
    endAt: string;
    patientName: string;
    patientPhone?: string;
    patientUserId?: string;
    patientEmail?: string;
    patientCpf?: string;
    specialty?: string;
    notes?: string;
  },
): Promise<{
  id: string;
  patientName: string;
  startAt: string;
  endAt: string;
  googleCalendarSynced?: boolean;
}> {
  const res = await fetch(apiUrl(`/api/partner/health/calendar/units/${unitId}/appointments`), {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível criar o agendamento.'));
  return res.json() as Promise<{ id: string; patientName: string; startAt: string; endAt: string }>;
}

export async function updateHealthAppointment(
  appointmentId: string,
  body: {
    startAt?: string;
    endAt?: string;
    patientName?: string;
    patientPhone?: string;
    specialty?: string;
    notes?: string;
  },
): Promise<{ googleCalendarSynced?: boolean }> {
  const res = await fetch(apiUrl(`/api/partner/health/calendar/appointments/${appointmentId}`), {
    method: 'PATCH',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível atualizar o agendamento.'));
  return res.json() as Promise<{ googleCalendarSynced?: boolean }>;
}

export type HealthAppointmentCheckInResult = {
  ok: true;
  alreadyConfirmed: boolean;
  appointmentId: string;
  status: 'checked_in';
  holderName: string;
  message: string;
};

/** Atendimento atual: confirma a consulta lendo o QR do paciente (dentro da janela de check-in). */
export async function checkInHealthAppointment(
  appointmentId: string,
  code: string,
): Promise<HealthAppointmentCheckInResult> {
  const res = await fetch(
    apiUrl(`/api/partner/health/calendar/appointments/${appointmentId}/check-in`),
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ code }),
    },
  );
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível confirmar o atendimento.'));
  return res.json() as Promise<HealthAppointmentCheckInResult>;
}

export async function cancelHealthAppointment(appointmentId: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/partner/health/calendar/appointments/${appointmentId}`), {
    method: 'DELETE',
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseApiError(res, 'Não foi possível cancelar.'));
}
export type ClinicProfessionalGoogleStatus = 'connected' | 'disconnected' | 'error' | 'no_login';

export type ClinicProfessionalCalendarStatus = {
  linkId: string;
  professionalId: string;
  userId: string | null;
  displayName: string;
  unitId: string;
  linkStatus: string;
  googleStatus: ClinicProfessionalGoogleStatus;
  googleLastSyncedAt: string | null;
  googleLastError: string | null;
};

/** Gestor da clínica: status do Google Agenda dos profissionais vinculados à rede. */
export async function fetchClinicProfessionalsCalendarStatus(
  networkId: string,
): Promise<ClinicProfessionalCalendarStatus[]> {
  const res = await fetch(
    apiUrl(
      `/api/partner/health/clinic/${encodeURIComponent(networkId)}/professionals/calendar-status`,
    ),
    { headers: authHeaders() },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Não foi possível carregar as agendas dos profissionais.'));
  }
  const data = (await res.json()) as { items: ClinicProfessionalCalendarStatus[] };
  return data.items ?? [];
}
