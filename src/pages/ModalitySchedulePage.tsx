import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Link } from 'react-router-dom';
import {
  fetchModalityReservationsRange,
  fetchModalitySlots,
  saveModalitySlotOverrides,
  saveModalitySlots,
} from '../api/client';
import {
  fetchClinicProfessionals,
  fetchMyHealthProfile,
  type ClinicProfessionalRow,
} from '../api/health';
import { HealthProfessionalSelect } from '../components/HealthProfessionalSelect';
import { InstructorField } from '../components/InstructorField';
import {
  displayNamesForSpecialty,
  pickProfessionalForSpecialty,
  professionalsForScheduleContext,
} from '../data/healthScheduleProfessionals';
import { DayScheduleOverview } from '../components/DayScheduleOverview';
import { ModalityDayNavigator } from '../components/ModalityDayNavigator';
import { ModalityReservationCalendar } from '../components/ModalityReservationCalendar';
import {
  HealthAppointmentModal,
  type HealthAppointmentPresetSlot,
} from '../components/HealthAppointmentModal';
import { HealthCalendarConnectionsCard } from '../components/HealthCalendarConnectionsCard';
import { HealthClinicProfessionalCalendarsPanel } from '../components/HealthClinicProfessionalCalendarsPanel';
import {
  AgendaStatsBar,
  HealthDayAgendaOverview,
  type HealthDayBookableSlot,
} from '../components/HealthDayAgendaOverview';
import { buildHealthDayTimeline, healthDayTimelineStats } from '../data/healthDayTimeline';
import {
  mergeHealthAppointmentsIntoDaySlots,
  overridesWithoutPhantomCancelBlocks,
} from '../data/healthSlotBookings';
import { UnitScopeBanner } from '../components/UnitSwitcher';
import { fetchHealthCalendarEvents, type HealthCalendarEvent } from '../api/healthCalendar';
import type { GoogleSyncSlotPayload } from '../api/client';
import { healthMonthCountsByDate, healthMonthMarkersByDate } from '../data/healthCalendarMonth';
import { IS_HEALTH_PORTAL } from '../config';
import {
  isHealthClinicTeam,
  isHealthProfessional,
  professionalMayEditUnit,
} from '../data/healthPortalAudience';
import { unitEditPath } from '../data/unitEditPaths';
import { schedulePortalCopy as schedCopy } from '../data/portalCopy';
import {
  collectInstructorNames,
  registerInstructorName,
} from '../data/instructors';
import {
  blockedTemplateSlotsForDate,
  buildDaySlotRows,
  buildDayVagaFlowRows,
  buildOccurrenceKey,
  collapseContainedDaySlotRows,
  stripExtraOverridesContainedInInterval,
  reservationDisplayStatus,
} from '../data/modalityOccurrences';
import type { DaySlotRow, DayVagaFlowRow } from '../data/modalityOccurrences';
import {
  monthKeyFromDate,
  monthRange,
  reservationCountsByDate,
  todayDateInput,
} from '../data/modalityCalendar';
import { sortModalitiesAlphabetically } from '../data/modalitySort';
import { useFlash } from '../flashContext';
import { usePortal } from '../portalContext';
import type {
  ModalityReservation,
  ModalitySlotOverride,
  ModalitySlotTemplate,
} from '../types';
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from '../types';
import './ModalitySchedulePage.css';

function newTemplateId(): string {
  return `mst-${crypto.randomUUID()}`;
}

function newOverrideId(): string {
  return `mso-${crypto.randomUUID()}`;
}

const DAY_RESERVAS_LAYOUT_KEY = 'connect-partner:day-reservas-layout';
const SCHEDULE_VIEW_MODE_KEY = 'connect-partner:schedule-view-mode';

type DayReservasLayout = 'table' | 'cards';
type ScheduleViewMode = 'day' | 'month';

function readDayReservasLayout(): DayReservasLayout {
  try {
    const stored = localStorage.getItem(DAY_RESERVAS_LAYOUT_KEY);
    if (stored === 'table' || stored === 'cards') return stored;
  } catch {
    /* ignore */
  }
  return 'table';
}

function readScheduleViewMode(): ScheduleViewMode {
  try {
    const stored = localStorage.getItem(SCHEDULE_VIEW_MODE_KEY);
    if (stored === 'day' || stored === 'month') return stored;
  } catch {
    /* ignore */
  }
  return 'day';
}

function todayInput(): string {
  return todayDateInput();
}

const emptyTemplate = (
  modalities: string[],
  dayOfWeek: ModalitySlotTemplate['dayOfWeek'] = 'mon',
): ModalitySlotTemplate => ({
  id: newTemplateId(),
  modality: modalities[0] ?? '',
  instructorName: '',
  dayOfWeek,
  startTime: '07:00',
  endTime: '08:00',
  capacity: IS_HEALTH_PORTAL ? 1 : 10,
  active: true,
});

const WEEKDAY_CHIP_LABELS: Record<ModalitySlotTemplate['dayOfWeek'], string> = {
  mon: 'Seg',
  tue: 'Ter',
  wed: 'Qua',
  thu: 'Qui',
  fri: 'Sex',
  sat: 'Sáb',
  sun: 'Dom',
};

const emptyOverride = (modalities: string[]): ModalitySlotOverride => ({
  id: newOverrideId(),
  date: todayInput(),
  kind: 'cancel',
  modality: modalities[0] ?? '',
  instructorName: '',
  startTime: '07:00',
  endTime: '08:00',
  capacity: IS_HEALTH_PORTAL ? 1 : 10,
});

export function ModalitySchedulePage() {
  const { unit, refresh, healthSession } = usePortal();
  const flash = useFlash();
  const [templates, setTemplates] = useState<ModalitySlotTemplate[]>([]);
  const [overrides, setOverrides] = useState<ModalitySlotOverride[]>([]);
  const [instructors, setInstructors] = useState<string[]>([]);
  const [monthReservations, setMonthReservations] = useState<ModalityReservation[]>([]);
  const [reservationDate, setReservationDate] = useState(todayInput());
  const [calendarMonth, setCalendarMonth] = useState(() => monthKeyFromDate(todayInput()));
  const [loadingReservations, setLoadingReservations] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveHint, setSaveHint] = useState<string | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const persistSeqRef = useRef(0);
  const [draftTemplate, setDraftTemplate] = useState<ModalitySlotTemplate | null>(null);
  const [templateDraftDays, setTemplateDraftDays] = useState<ModalitySlotTemplate['dayOfWeek'][]>(
    [],
  );
  const [draftOverride, setDraftOverride] = useState<ModalitySlotOverride | null>(null);
  const [weeklyGradeExpanded, setWeeklyGradeExpanded] = useState(false);
  const [overridesExpanded, setOverridesExpanded] = useState(false);
  const [dayReservasLayout, setDayReservasLayout] = useState<DayReservasLayout>(readDayReservasLayout);
  const [scheduleViewMode, setScheduleViewMode] = useState<ScheduleViewMode>(readScheduleViewMode);
  const [healthCalendarEvents, setHealthCalendarEvents] = useState<HealthCalendarEvent[]>([]);
  const [loadingHealthEvents, setLoadingHealthEvents] = useState(false);
  const [appointmentModalOpen, setAppointmentModalOpen] = useState(false);
  const [appointmentPresetSlot, setAppointmentPresetSlot] =
    useState<HealthAppointmentPresetSlot | null>(null);
  const openAppointmentModal = useCallback((preset?: HealthDayBookableSlot | null) => {
    setAppointmentPresetSlot(
      preset
        ? {
            startTime: preset.startTime,
            endTime: preset.endTime,
            modality: preset.modality,
            openWindow: preset.openWindow,
          }
        : null,
    );
    setAppointmentModalOpen(true);
  }, []);
  const [healthUnitProfessionals, setHealthUnitProfessionals] = useState<ClinicProfessionalRow[]>(
    [],
  );
  const [myProfileSpecialties, setMyProfileSpecialties] = useState<string[]>([]);

  const sortedModalities = useMemo(
    () => sortModalitiesAlphabetically(unit.modalities),
    [unit.modalities],
  );

  const loadSlots = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchModalitySlots(unit.id);
      setTemplates(data.templates);
      setOverrides(data.overrides);
      setInstructors(data.instructors ?? collectInstructorNames(data.templates, data.overrides));
    } catch (e) {
      flash.error(e instanceof Error ? e.message : 'Não foi possível carregar a agenda.');
    } finally {
      setLoading(false);
    }
  }, [unit.id]);

  const loadMonthReservations = useCallback(async () => {
    setLoadingReservations(true);
    try {
      const { from, to } = monthRange(calendarMonth);
      const data = await fetchModalityReservationsRange(unit.id, from, to);
      setMonthReservations(data.reservations);
    } catch {
      setMonthReservations([]);
    } finally {
      setLoadingReservations(false);
    }
  }, [unit.id, calendarMonth]);

  useEffect(() => {
    void loadSlots();
  }, [loadSlots]);

  useEffect(() => {
    if (!IS_HEALTH_PORTAL) {
      setMyProfileSpecialties([]);
      return;
    }
    void fetchMyHealthProfile()
      .then((profile) => setMyProfileSpecialties(profile.specialties ?? []))
      .catch(() => setMyProfileSpecialties([]));
  }, []);

  useEffect(() => {
    if (!IS_HEALTH_PORTAL || !unit.networkId) {
      setHealthUnitProfessionals([]);
      return;
    }
    const applyRows = (rows: ClinicProfessionalRow[]) => {
      setHealthUnitProfessionals(
        professionalsForScheduleContext(rows, unit, healthSession, myProfileSpecialties),
      );
    };
    void fetchClinicProfessionals(unit.networkId)
      .then(applyRows)
      .catch(() => applyRows([]));
  }, [unit, healthSession, myProfileSpecialties]);

  useEffect(() => {
    void loadMonthReservations();
  }, [loadMonthReservations]);

  const enterGoogleSyncRef = useRef<{ unitId: string; day: string } | null>(null);

  const applySlotsPayload = useCallback((data: Awaited<ReturnType<typeof fetchModalitySlots>>) => {
    setTemplates(data.templates);
    setOverrides(data.overrides);
    setInstructors(data.instructors ?? collectInstructorNames(data.templates, data.overrides));
  }, []);

  const reloadScheduleFromApi = useCallback(async () => {
    try {
      const data = await fetchModalitySlots(unit.id);
      applySlotsPayload(data);
    } catch {
      /* mantém estado local */
    }
  }, [unit.id, applySlotsPayload]);

  const loadHealthCalendarEvents = useCallback(
    async (options?: { syncDay?: string }) => {
      if (!IS_HEALTH_PORTAL) return;
      setLoadingHealthEvents(true);
      try {
        const { from, to } = monthRange(calendarMonth);
        const events = await fetchHealthCalendarEvents(unit.id, from, to, options);
        setHealthCalendarEvents(events);
        await reloadScheduleFromApi();
      } catch {
        setHealthCalendarEvents([]);
      } finally {
        setLoadingHealthEvents(false);
      }
    },
    [unit.id, calendarMonth, reloadScheduleFromApi],
  );

  const maybeEnterDayGoogleSync = useCallback(
    (day: string) => {
      if (!IS_HEALTH_PORTAL || !day) return undefined;
      const prev = enterGoogleSyncRef.current;
      if (prev?.unitId === unit.id && prev.day === day) return undefined;
      enterGoogleSyncRef.current = { unitId: unit.id, day };
      return day;
    },
    [unit.id],
  );

  useEffect(() => {
    const syncDay = maybeEnterDayGoogleSync(reservationDate);
    void loadHealthCalendarEvents(syncDay ? { syncDay } : undefined);
  }, [loadHealthCalendarEvents, reservationDate, maybeEnterDayGoogleSync]);

  useEffect(() => {
    if (!IS_HEALTH_PORTAL) return;
    const onSynced = () => {
      void reloadScheduleFromApi();
      void loadHealthCalendarEvents();
    };
    window.addEventListener('health-calendar-synced', onSynced);
    return () => window.removeEventListener('health-calendar-synced', onSynced);
  }, [loadHealthCalendarEvents, reloadScheduleFromApi]);

  useEffect(() => {
    if (!IS_HEALTH_PORTAL) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void reloadScheduleFromApi();
      void loadHealthCalendarEvents();
    };
    const id = window.setInterval(tick, 2 * 60_000);
    const onFocus = () => tick();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [loadHealthCalendarEvents, reloadScheduleFromApi]);

  const reservationCounts = useMemo(
    () => reservationCountsByDate(monthReservations),
    [monthReservations],
  );

  /** Ignora bloqueios importados só de assinatura iCal (integração iCal removida da UI). */
  const healthAgendaEvents = useMemo(
    () =>
      IS_HEALTH_PORTAL
        ? healthCalendarEvents.filter(
            (e) => e.kind !== 'external_busy' || e.source !== 'ical',
          )
        : healthCalendarEvents,
    [healthCalendarEvents],
  );

  const healthMonthMarkers = useMemo(
    () => (IS_HEALTH_PORTAL ? healthMonthMarkersByDate(healthAgendaEvents) : new Map()),
    [healthAgendaEvents],
  );

  const healthAppointmentCounts = useMemo(() => {
    if (!IS_HEALTH_PORTAL) return reservationCounts;
    return healthMonthCountsByDate(healthAgendaEvents, reservationCounts);
  }, [healthAgendaEvents, reservationCounts]);

  const showHealthCalendarUi = IS_HEALTH_PORTAL && isHealthProfessional(healthSession);
  const showClinicCalendarsPanel = IS_HEALTH_PORTAL && isHealthClinicTeam(healthSession);
  const canBookHealthAppointment =
    IS_HEALTH_PORTAL && professionalMayEditUnit(healthSession, unit.id);

  const healthDayOverrides = useMemo(() => {
    if (!IS_HEALTH_PORTAL) return overrides;
    return overridesWithoutPhantomCancelBlocks(
      reservationDate,
      templates,
      overrides,
      healthAgendaEvents,
    );
  }, [reservationDate, templates, overrides, healthAgendaEvents]);

  const daySlotRows = useMemo(() => {
    const scheduleOverrides = IS_HEALTH_PORTAL ? healthDayOverrides : overrides;
    const rows = buildDaySlotRows(
      reservationDate,
      templates,
      scheduleOverrides,
      monthReservations,
    );
    if (!IS_HEALTH_PORTAL) return rows;
    const merged = mergeHealthAppointmentsIntoDaySlots(reservationDate, rows, healthAgendaEvents);
    return collapseContainedDaySlotRows(reservationDate, merged);
  }, [
    reservationDate,
    templates,
    overrides,
    healthDayOverrides,
    monthReservations,
    healthAgendaEvents,
  ]);

  const dayVagaFlowRows = useMemo(() => buildDayVagaFlowRows(daySlotRows), [daySlotRows]);

  const blockedDaySlots = useMemo(
    () =>
      IS_HEALTH_PORTAL
        ? blockedTemplateSlotsForDate(reservationDate, templates, healthDayOverrides)
        : [],
    [reservationDate, templates, healthDayOverrides],
  );

  const healthDayStats = useMemo(() => {
    if (!IS_HEALTH_PORTAL) return null;
    return healthDayTimelineStats(
      buildHealthDayTimeline(
        reservationDate,
        daySlotRows,
        blockedDaySlots,
        healthAgendaEvents,
      ),
    );
  }, [reservationDate, daySlotRows, blockedDaySlots, healthAgendaEvents]);

  const onSelectReservationDate = (date: string) => {
    setReservationDate(date);
    const nextMonth = monthKeyFromDate(date);
    if (nextMonth !== calendarMonth) {
      setCalendarMonth(nextMonth);
    }
  };

  const onOpenDayViewFromMonth = (date: string) => {
    onSelectReservationDate(date);
    setScheduleViewMode('day');
    try {
      localStorage.setItem(SCHEDULE_VIEW_MODE_KEY, 'day');
    } catch {
      /* ignore */
    }
  };

  const onCalendarMonthChange = (monthKey: string) => {
    setCalendarMonth(monthKey);
    if (!reservationDate.startsWith(monthKey)) {
      setReservationDate(`${monthKey}-01`);
    }
  };

  const templatesByDay = useMemo(() => {
    const map = new Map<ModalitySlotTemplate['dayOfWeek'], ModalitySlotTemplate[]>();
    for (const day of WEEKDAY_ORDER) map.set(day, []);
    for (const t of templates) {
      map.get(t.dayOfWeek)?.push(t);
    }
    for (const day of WEEKDAY_ORDER) {
      map.get(day)?.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [templates]);

  const totalTemplates = templates.length;

  const persistSchedule = useCallback(
    async (
      nextTemplates: ModalitySlotTemplate[],
      nextOverrides: ModalitySlotOverride[],
      nextInstructors: string[],
      googleSyncSlot?: GoogleSyncSlotPayload,
    ) => {
      const seq = ++persistSeqRef.current;
      setSaving(true);
      setSaveHint(null);
      try {
        await saveModalitySlots(unit.id, nextTemplates, nextInstructors);
        if (seq !== persistSeqRef.current) return;
        const overridesResult = await saveModalitySlotOverrides(
          unit.id,
          nextOverrides,
          googleSyncSlot ? { googleSyncSlot } : undefined,
        );
        if (
          IS_HEALTH_PORTAL &&
          googleSyncSlot &&
          overridesResult.googleCalendarSynced === false
        ) {
          flash.error(
            overridesResult.googleSyncError?.trim() ||
              'Horário salvo aqui, mas o Google Agenda não foi atualizado. Verifique a conexão em Calendários.',
          );
        }
        if (seq !== persistSeqRef.current) return;
        const data = await fetchModalitySlots(unit.id);
        if (seq !== persistSeqRef.current) return;
        setTemplates(data.templates);
        setOverrides(data.overrides);
        setInstructors(data.instructors);
        setDraftTemplate((current) => {
          if (!current) return current;
          return data.templates.find((t) => t.id === current.id) ?? current;
        });
        setDraftOverride((current) => {
          if (!current) return current;
          return data.overrides.find((o) => o.id === current.id) ?? current;
        });
        setSaveHint('Salvo');
        void refresh();
        void loadMonthReservations();
      } catch (e) {
        if (seq !== persistSeqRef.current) return;
        flash.error(e instanceof Error ? e.message : 'Não foi possível salvar.');
        void loadSlots();
      } finally {
        if (seq === persistSeqRef.current) {
          setSaving(false);
        }
      }
    },
    [unit.id, flash, refresh, loadMonthReservations, loadSlots],
  );

  const schedulePersist = useCallback(
    (
      nextTemplates: ModalitySlotTemplate[],
      nextOverrides: ModalitySlotOverride[],
      nextInstructors: string[],
      debounceMs = 0,
    ) => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      const run = () => {
        void persistSchedule(nextTemplates, nextOverrides, nextInstructors);
      };
      if (debounceMs > 0) {
        saveTimerRef.current = setTimeout(run, debounceMs);
      } else {
        run();
      }
    },
    [persistSchedule],
  );

  const toggleDaySlotBlock = useCallback(
    (
      ref: { slotTemplateId?: string; overrideId?: string; occurrenceKey?: string },
      block: boolean,
    ) => {
      const overrideId = ref.overrideId?.trim();
      const slotTemplateId = ref.slotTemplateId?.trim();
      let occurrenceKey = ref.occurrenceKey?.trim();

      if (overrideId && !slotTemplateId) {
        if (!block) return;
        const extra = overrides.find(
          (o) => o.kind === 'extra' && o.id === overrideId && o.date === reservationDate,
        );
        if (!occurrenceKey && extra) {
          occurrenceKey = buildOccurrenceKey({
            occurrenceDate: extra.date,
            startTime: extra.startTime,
            endTime: extra.endTime,
            modality: extra.modality,
            overrideId: extra.id,
          });
        }
        const nextOverrides = overrides.filter(
          (o) => !(o.kind === 'extra' && o.id === overrideId && o.date === reservationDate),
        );
        if (nextOverrides.length === overrides.length) return;
        void (async () => {
          await persistSchedule(templates, nextOverrides, instructors, {
            occurrenceDate: reservationDate,
            overrideId,
            occurrenceKey,
            removeFromGoogle: true,
          });
          if (IS_HEALTH_PORTAL) void loadHealthCalendarEvents();
        })();
        return;
      }

      if (!slotTemplateId) return;
      const template = templates.find((t) => t.id === slotTemplateId);
      if (!template) return;
      if (!occurrenceKey) {
        const patch = overrides.find(
          (o) =>
            o.kind === 'patch' &&
            o.date === reservationDate &&
            o.slotTemplateId === slotTemplateId,
        );
        occurrenceKey = buildOccurrenceKey({
          occurrenceDate: reservationDate,
          startTime: patch?.startTime ?? template.startTime,
          endTime: patch?.endTime ?? template.endTime,
          modality: patch?.modality ?? template.modality,
          slotTemplateId,
        });
      }
      let nextOverrides = [...overrides];
      if (block) {
        const exists = nextOverrides.some(
          (o) =>
            o.kind === 'cancel' &&
            o.date === reservationDate &&
            o.slotTemplateId === slotTemplateId,
        );
        if (!exists) {
          nextOverrides.push({
            id: newOverrideId(),
            date: reservationDate,
            kind: 'cancel',
            slotTemplateId,
            modality: template.modality,
            instructorName: template.instructorName,
            startTime: template.startTime,
            endTime: template.endTime,
            capacity: 1,
          });
        }
      } else {
        nextOverrides = nextOverrides.filter(
          (o) =>
            !(
              o.kind === 'cancel' &&
              o.date === reservationDate &&
              o.slotTemplateId === slotTemplateId
            ),
        );
      }

      void (async () => {
        await persistSchedule(templates, nextOverrides, instructors, {
          occurrenceDate: reservationDate,
          slotTemplateId,
          occurrenceKey,
          removeFromGoogle: block,
        });
        if (IS_HEALTH_PORTAL) void loadHealthCalendarEvents();
      })();
    },
    [templates, overrides, reservationDate, instructors, persistSchedule, loadHealthCalendarEvents],
  );

  const markTimeRangeAsFree = useCallback(
    (startTime: string, endTime: string) => {
      const extra = overrides.find(
        (o) =>
          o.kind === 'extra' &&
          o.date === reservationDate &&
          o.startTime === startTime &&
          o.endTime === endTime,
      );
      if (extra) {
        if (!window.confirm(schedCopy.dayExtraSlotRemoveConfirm)) return;
        toggleDaySlotBlock({ overrideId: extra.id }, true);
        flash.success(schedCopy.dayMarkedFreeToast || 'Horário marcado como livre.');
        return;
      }

      const dayKey = (() => {
        const keys: ModalitySlotTemplate['dayOfWeek'][] = [
          'sun',
          'mon',
          'tue',
          'wed',
          'thu',
          'fri',
          'sat',
        ];
        return keys[new Date(`${reservationDate}T12:00:00`).getDay()];
      })();

      for (const template of templates) {
        if (!template.active || template.dayOfWeek !== dayKey) continue;
        const patch = overrides.find(
          (o) =>
            o.kind === 'patch' &&
            o.date === reservationDate &&
            o.slotTemplateId === template.id,
        );
        const st = patch?.startTime ?? template.startTime;
        const et = patch?.endTime ?? template.endTime;
        if (st !== startTime || et !== endTime) continue;
        if (
          overrides.some(
            (o) =>
              o.kind === 'cancel' &&
              o.date === reservationDate &&
              o.slotTemplateId === template.id,
          )
        ) {
          flash.success(schedCopy.dayAlreadyFreeToast || 'Esta faixa já está livre.');
          return;
        }
        if (!window.confirm(schedCopy.daySlotBlockConfirm)) return;
        toggleDaySlotBlock({ slotTemplateId: template.id }, true);
        flash.success(schedCopy.dayMarkedFreeToast || 'Horário marcado como livre.');
        return;
      }

      flash.success(schedCopy.dayAlreadyFreeToast || 'Esta faixa já está livre.');
    },
    [overrides, reservationDate, templates, flash, schedCopy, toggleDaySlotBlock],
  );

  const addSlotToGradeFromFreeWindow = useCallback(
    async (startTime: string, endTime: string) => {
      const duplicate = overrides.some(
        (o) =>
          o.kind === 'extra' &&
          o.date === reservationDate &&
          o.startTime === startTime &&
          o.endTime === endTime,
      );
      if (duplicate) {
        flash.error(schedCopy.dayOpenWindowSlotDuplicate);
        return;
      }

      const profileModality = myProfileSpecialties.find((s) =>
        sortedModalities.some((m) => m.toLowerCase() === s.trim().toLowerCase()),
      );
      const modality = profileModality ?? sortedModalities[0] ?? '';
      if (!modality) {
        flash.error('Cadastre ao menos uma especialidade na unidade.');
        return;
      }

      const meName = healthSession?.professional?.displayName?.trim() ?? '';
      let instructorName = pickProfessionalForSpecialty(
        healthUnitProfessionals,
        modality,
        meName,
      );
      if (!instructorName && meName) {
        const allowed = displayNamesForSpecialty(healthUnitProfessionals, modality);
        if (allowed.length === 0 || allowed.includes(meName)) {
          instructorName = meName;
        }
      }
      if (!instructorName) {
        flash.error(schedCopy.scheduleProfessionalRequired);
        return;
      }

      const overrideRow: ModalitySlotOverride = {
        id: newOverrideId(),
        date: reservationDate,
        kind: 'extra',
        modality,
        instructorName,
        startTime,
        endTime,
        capacity: 1,
      };

      const nextInstructors = registerInstructorName(instructors, instructorName);
      const nextOverrides = [...overrides, overrideRow];
      await persistSchedule(templates, nextOverrides, nextInstructors, {
        occurrenceDate: reservationDate,
        overrideId: overrideRow.id,
      });
      flash.success(schedCopy.dayOpenWindowSlotCreated);
      if (IS_HEALTH_PORTAL) void loadHealthCalendarEvents();
    },
    [
      overrides,
      reservationDate,
      sortedModalities,
      myProfileSpecialties,
      healthUnitProfessionals,
      healthSession,
      instructors,
      templates,
      flash,
      schedCopy,
      persistSchedule,
      loadHealthCalendarEvents,
    ],
  );

  useEffect(
    () => () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!saveHint) return;
    const timer = setTimeout(() => setSaveHint(null), 2500);
    return () => clearTimeout(timer);
  }, [saveHint]);

  const registerInstructor = useCallback((_name: string) => {
    /* cadastro efetivo ocorre no persistSchedule (MariaDB) */
  }, []);

  const onSaveAll = async () => {
    const mergedInstructors = collectInstructorNames(templates, overrides, instructors);
    await persistSchedule(templates, overrides, mergedInstructors);
  };

  const openTemplateDraft = (draft: ModalitySlotTemplate) => {
    setWeeklyGradeExpanded(true);
    setTemplateDraftDays([draft.dayOfWeek]);
    let next = draft;
    if (IS_HEALTH_PORTAL) {
      next = {
        ...draft,
        capacity: 1,
        instructorName: pickProfessionalForSpecialty(
          healthUnitProfessionals,
          draft.modality,
          draft.instructorName ?? '',
        ),
      };
    }
    setDraftTemplate(next);
  };

  const openOverrideDraft = (draft: ModalitySlotOverride) => {
    setOverridesExpanded(true);
    setDraftOverride(draft);
  };

  const weeklyGradeSummary =
    totalTemplates === 0
      ? 'Nenhuma faixa cadastrada'
      : `${totalTemplates} faixa${totalTemplates === 1 ? '' : 's'} na semana`;

  const overridesSummary =
    overrides.length === 0
      ? 'Nenhuma exceção cadastrada'
      : overrides.length === 1
        ? '1 exceção cadastrada'
        : `${overrides.length} exceções cadastradas`;

  const closeTemplateDraft = () => {
    setTemplateDraftDays([]);
    setDraftTemplate(null);
  };

  const toggleTemplateDraftDay = (day: ModalitySlotTemplate['dayOfWeek']) => {
    setTemplateDraftDays((prev) => {
      const has = prev.includes(day);
      if (has && prev.length <= 1) {
        return prev;
      }
      const next = has ? prev.filter((d) => d !== day) : [...prev, day];
      const ordered = WEEKDAY_ORDER.filter((d) => next.includes(d));
      setDraftTemplate((current) =>
        current ? { ...current, dayOfWeek: ordered[0] ?? current.dayOfWeek } : current,
      );
      return ordered;
    });
  };

  const orderedDraftDays = useMemo(
    () => WEEKDAY_ORDER.filter((d) => templateDraftDays.includes(d)),
    [templateDraftDays],
  );

  const upsertTemplate = () => {
    if (!draftTemplate) return;
    const templateRow: ModalitySlotTemplate = IS_HEALTH_PORTAL
      ? { ...draftTemplate, capacity: 1, active: true }
      : { ...draftTemplate, active: draftTemplate.active !== false };
    if (IS_HEALTH_PORTAL) {
      if (!templateRow.instructorName?.trim()) {
        flash.error(schedCopy.scheduleProfessionalRequired);
        return;
      }
      const allowed = displayNamesForSpecialty(healthUnitProfessionals, templateRow.modality);
      if (!allowed.includes(templateRow.instructorName.trim())) {
        flash.error(schedCopy.scheduleProfessionalRequired);
        return;
      }
    }
    let nextInstructors = instructors;
    if (templateRow.instructorName?.trim()) {
      nextInstructors = registerInstructorName(instructors, templateRow.instructorName);
    }

    const days =
      orderedDraftDays.length > 0 ? orderedDraftDays : [templateRow.dayOfWeek];
    if (days.length === 0) {
      flash.error('Marque pelo menos um dia da semana.');
      return;
    }

    const matchesSlot = (t: ModalitySlotTemplate, day: ModalitySlotTemplate['dayOfWeek']) =>
      t.dayOfWeek === day &&
      t.modality === templateRow.modality &&
      t.startTime === templateRow.startTime &&
      t.endTime === templateRow.endTime &&
      (t.instructorName ?? '') === (templateRow.instructorName ?? '');

    let nextTemplates = [...templates];
    const idx = nextTemplates.findIndex((t) => t.id === templateRow.id);
    const isNew = idx < 0;

    if (isNew) {
      for (const day of days) {
        if (nextTemplates.some((t) => matchesSlot(t, day))) continue;
        nextTemplates.push({
          ...templateRow,
          id: newTemplateId(),
          dayOfWeek: day,
        });
      }
    } else {
      const existing = nextTemplates[idx]!;
      const primaryDay = days.includes(existing.dayOfWeek) ? existing.dayOfWeek : days[0]!;
      nextTemplates[idx] = { ...templateRow, dayOfWeek: primaryDay };
      for (const day of days) {
        if (day === primaryDay) continue;
        if (nextTemplates.some((t) => matchesSlot(t, day))) continue;
        nextTemplates.push({
          ...templateRow,
          id: newTemplateId(),
          dayOfWeek: day,
        });
      }
    }

    closeTemplateDraft();
    schedulePersist(nextTemplates, overrides, nextInstructors);
  };

  const removeTemplate = (id: string) => {
    schedulePersist(
      templates.filter((t) => t.id !== id),
      overrides,
      instructors,
    );
  };

  const upsertOverride = () => {
    if (!draftOverride) return;
    const overrideRow: ModalitySlotOverride = IS_HEALTH_PORTAL
      ? { ...draftOverride, capacity: draftOverride.kind === 'cancel' ? draftOverride.capacity : 1 }
      : draftOverride;
    if (IS_HEALTH_PORTAL && overrideRow.kind !== 'cancel') {
      if (!overrideRow.instructorName?.trim()) {
        flash.error(schedCopy.scheduleProfessionalRequired);
        return;
      }
      const allowed = displayNamesForSpecialty(healthUnitProfessionals, overrideRow.modality);
      if (!allowed.includes(overrideRow.instructorName.trim())) {
        flash.error(schedCopy.scheduleProfessionalRequired);
        return;
      }
    }
    let nextInstructors = instructors;
    if (overrideRow.instructorName?.trim()) {
      nextInstructors = registerInstructorName(instructors, overrideRow.instructorName);
    }

    let nextOverrides = [...overrides];
    const idx = nextOverrides.findIndex((o) => o.id === overrideRow.id);
    if (idx >= 0) {
      nextOverrides[idx] = overrideRow;
    } else {
      nextOverrides.push(overrideRow);
    }

    setDraftOverride(null);
    schedulePersist(templates, nextOverrides, nextInstructors);
  };

  const removeOverride = (id: string) => {
    schedulePersist(templates, overrides.filter((o) => o.id !== id), instructors);
  };

  useEffect(() => {
    if (!draftTemplate || saving) return;
    const existing = templates.find((t) => t.id === draftTemplate.id);
    if (!existing) return;

    const changed =
      existing.modality !== draftTemplate.modality ||
      (existing.instructorName ?? '') !== (draftTemplate.instructorName ?? '') ||
      existing.dayOfWeek !== draftTemplate.dayOfWeek ||
      existing.startTime !== draftTemplate.startTime ||
      existing.endTime !== draftTemplate.endTime ||
      existing.capacity !== draftTemplate.capacity ||
      existing.active !== draftTemplate.active;

    if (!changed) return;

    const timer = setTimeout(() => {
      let nextInstructors = instructors;
      if (draftTemplate.instructorName?.trim()) {
        nextInstructors = registerInstructorName(instructors, draftTemplate.instructorName);
      }
      const nextTemplates = templates.map((t) =>
        t.id === draftTemplate.id ? draftTemplate : t,
      );
      schedulePersist(nextTemplates, overrides, nextInstructors);
    }, 700);

    return () => clearTimeout(timer);
  }, [draftTemplate, templates, overrides, instructors, schedulePersist, saving]);

  if (!unit.modalities.length) {
    return (
      <div className="page-stack">
        <UnitScopeBanner />
        <header>
          <h1 className="page-title">{schedCopy.pageTitle}</h1>
          <p className="page-subtitle">
            {schedCopy.emptySubtitleBefore}
            <Link to={unitEditPath(unit.id, 'modalidades')}>{schedCopy.emptyLinkLabel}</Link>
            {schedCopy.emptySubtitleAfter}
          </p>
        </header>
        {showClinicCalendarsPanel ? <HealthClinicProfessionalCalendarsPanel /> : null}
      </div>
    );
  }

  return (
    <div className="page-stack modality-schedule-page">
      <UnitScopeBanner />
      <header>
        <h1 className="page-title">{schedCopy.pageTitle}</h1>
        <p className="page-subtitle">{schedCopy.subtitle}</p>
      </header>

      {schedCopy.appHint ? (
        <p className="card modality-schedule-app-hint" style={{ padding: '1rem 1.25rem', marginBottom: 0 }}>
          {schedCopy.appHint}
        </p>
      ) : null}

      {showClinicCalendarsPanel ? <HealthClinicProfessionalCalendarsPanel /> : null}

      {showHealthCalendarUi ? <HealthCalendarConnectionsCard /> : null}

      {loading ? <p className="modality-schedule-loading">Carregando agenda…</p> : null}

      <section className="card modality-schedule-section modality-schedule-section-calendar">
          <div className="modality-schedule-section-head">
          <div>
            <h2 className="section-title">
              {scheduleViewMode === 'day' ? schedCopy.dayViewTitle : schedCopy.monthViewTitle}
            </h2>
            <p className="modality-schedule-section-lead">
              {scheduleViewMode === 'day' ? schedCopy.dayViewLead : schedCopy.monthViewLead}
            </p>
          </div>
          <div className="modality-schedule-section-head-actions">
            {canBookHealthAppointment ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => openAppointmentModal(null)}
              >
                {schedCopy.newAppointmentTitle}
              </button>
            ) : null}
          <div
            className="modality-schedule-layout-segment"
            role="group"
            aria-label="Modo de visualização da agenda"
          >
            <button
              type="button"
              className={
                scheduleViewMode === 'day'
                  ? 'modality-schedule-layout-segment-btn active'
                  : 'modality-schedule-layout-segment-btn'
              }
              onClick={() => {
                setScheduleViewMode('day');
                localStorage.setItem(SCHEDULE_VIEW_MODE_KEY, 'day');
              }}
            >
              Dia
            </button>
            <button
              type="button"
              className={
                scheduleViewMode === 'month'
                  ? 'modality-schedule-layout-segment-btn active'
                  : 'modality-schedule-layout-segment-btn'
              }
              onClick={() => {
                setScheduleViewMode('month');
                localStorage.setItem(SCHEDULE_VIEW_MODE_KEY, 'month');
              }}
            >
              Mês
            </button>
          </div>
          </div>
        </div>

        {scheduleViewMode === 'day' ? (
          <div className="modality-schedule-day-view">
            <div
              className={
                IS_HEALTH_PORTAL
                  ? 'modality-schedule-day-sticky-bar modality-schedule-day-sticky-bar--health'
                  : 'modality-schedule-day-sticky-bar'
              }
            >
              <ModalityDayNavigator date={reservationDate} onChange={onSelectReservationDate} />
              {IS_HEALTH_PORTAL && healthDayStats ? (
                <AgendaStatsBar stats={healthDayStats} />
              ) : null}
            </div>
            <div className="modality-schedule-day-scroll">
              {IS_HEALTH_PORTAL ? (
                <HealthDayAgendaOverview
                  unitId={unit.id}
                  date={reservationDate}
                  slotRows={daySlotRows}
                  blockedSlots={blockedDaySlots}
                  events={healthAgendaEvents}
                  loading={
                    loading ||
                    loadingReservations ||
                    (loadingHealthEvents && healthCalendarEvents.length === 0)
                  }
                  refreshing={loadingHealthEvents && healthCalendarEvents.length > 0}
                  hideStatsBar
                  canCancelAppointments={canBookHealthAppointment}
                  canManageSlots={canBookHealthAppointment}
                  canBookAppointments={canBookHealthAppointment}
                  onBookSlot={(slot) => openAppointmentModal(slot)}
                  onBlockSlot={(ref) => {
                    toggleDaySlotBlock(ref, true);
                    flash.success(schedCopy.dayMarkedFreeToast || 'Horário marcado como livre.');
                  }}
                  onUnblockSlot={(ref) => toggleDaySlotBlock(ref, false)}
                  onMarkTimeRangeAsFree={(range) =>
                    markTimeRangeAsFree(range.startTime, range.endTime)
                  }
                  onAddSlotToGrade={(range) =>
                    void addSlotToGradeFromFreeWindow(range.startTime, range.endTime)
                  }
                  onChanged={() => void loadHealthCalendarEvents()}
                />
              ) : (
                <DayScheduleOverview
                  date={reservationDate}
                  rows={daySlotRows}
                  loading={loading || loadingReservations}
                />
              )}
            </div>
          </div>
        ) : (
          <ModalityReservationCalendar
            monthKey={calendarMonth}
            selectedDate={reservationDate}
            countsByDate={healthAppointmentCounts}
            appointmentsByDate={IS_HEALTH_PORTAL ? healthMonthMarkers : undefined}
            loading={IS_HEALTH_PORTAL ? loadingHealthEvents : loadingReservations}
            onMonthChange={onCalendarMonthChange}
            onSelectDate={onSelectReservationDate}
            onOpenDayView={onOpenDayViewFromMonth}
          />
        )}

        {!IS_HEALTH_PORTAL ? (
          <div className="modality-schedule-day-detail">
            <div className="modality-schedule-day-detail-head">
              <h3 className="modality-schedule-day-detail-title">Reservas do dia</h3>
              {!loading && !loadingReservations && daySlotRows.length > 0 ? (
                <div
                  className="modality-schedule-layout-segment"
                  role="group"
                  aria-label="Layout das reservas do dia"
                >
                  <button
                    type="button"
                    className={
                      dayReservasLayout === 'table'
                        ? 'modality-schedule-layout-segment-btn active'
                        : 'modality-schedule-layout-segment-btn'
                    }
                    onClick={() => {
                      setDayReservasLayout('table');
                      localStorage.setItem(DAY_RESERVAS_LAYOUT_KEY, 'table');
                    }}
                  >
                    Tabela
                  </button>
                  <button
                    type="button"
                    className={
                      dayReservasLayout === 'cards'
                        ? 'modality-schedule-layout-segment-btn active'
                        : 'modality-schedule-layout-segment-btn'
                    }
                    onClick={() => {
                      setDayReservasLayout('cards');
                      localStorage.setItem(DAY_RESERVAS_LAYOUT_KEY, 'cards');
                    }}
                  >
                    Cards
                  </button>
                </div>
              ) : null}
            </div>
            {loading || loadingReservations ? (
              <p className="modality-schedule-empty">Carregando vagas…</p>
            ) : daySlotRows.length === 0 ? (
              <p className="modality-schedule-empty">Nenhuma vaga programada para esta data.</p>
            ) : dayReservasLayout === 'cards' ? (
              <DayReservasCards rows={daySlotRows} />
            ) : (
              <DayReservasTable rows={dayVagaFlowRows} />
            )}
          </div>
        ) : null}
      </section>

      {canBookHealthAppointment ? (
        <HealthAppointmentModal
          unitId={unit.id}
          date={reservationDate}
          specialties={sortedModalities}
          open={appointmentModalOpen}
          presetSlot={appointmentPresetSlot}
          onClose={() => {
            setAppointmentModalOpen(false);
            setAppointmentPresetSlot(null);
          }}
          onCreated={(result) => {
            const nextOverrides = stripExtraOverridesContainedInInterval(
              overrides,
              result.occurrenceDate,
              result.startTime,
              result.endTime,
            );
            if (nextOverrides.length !== overrides.length) {
              void persistSchedule(templates, nextOverrides, instructors);
            }
            void loadHealthCalendarEvents();
          }}
        />
      ) : null}

      <CollapsibleScheduleSection
        title={IS_HEALTH_PORTAL ? schedCopy.weeklyScheduleTitle : 'Grade semanal'}
        summary={
          IS_HEALTH_PORTAL && weeklyGradeSummary.startsWith('Nenhuma')
            ? schedCopy.weeklyScheduleLead.split('.')[0] + '.'
            : weeklyGradeSummary
        }
        expanded={weeklyGradeExpanded}
        onToggle={() => setWeeklyGradeExpanded((prev) => !prev)}
        actions={
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => openTemplateDraft(emptyTemplate(sortedModalities))}
          >
            Nova faixa
          </button>
        }
      >
        {draftTemplate ? (
          <TemplateForm
            draft={draftTemplate}
            modalities={sortedModalities}
            instructors={instructors}
            healthSchedule={IS_HEALTH_PORTAL}
            healthUnitProfessionals={healthUnitProfessionals}
            templateDraftDays={orderedDraftDays}
            onToggleDraftDay={toggleTemplateDraftDay}
            onSetDraftDays={(days) => {
              if (days.length === 0) return;
              setTemplateDraftDays(days);
              setDraftTemplate((current) =>
                current ? { ...current, dayOfWeek: days[0]! } : current,
              );
            }}
            onRegisterInstructor={registerInstructor}
            onChange={setDraftTemplate}
            onCancel={closeTemplateDraft}
            onSubmit={upsertTemplate}
          />
        ) : null}

        <div className="modality-schedule-week">
          {WEEKDAY_ORDER.map((day) => {
            const daySlots = templatesByDay.get(day) ?? [];
            return (
              <div
                key={day}
                className={`modality-schedule-day-block ${daySlots.length === 0 ? 'is-empty' : ''}`}
              >
                <div className="modality-schedule-day-head">
                  <div className="modality-schedule-day-title">
                    <h3>{WEEKDAY_LABELS[day]}</h3>
                    <span className="modality-schedule-day-count">
                      {daySlots.length === 0
                        ? 'Sem faixas'
                        : `${daySlots.length} faixa${daySlots.length === 1 ? '' : 's'}`}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => openTemplateDraft(emptyTemplate(sortedModalities, day))}
                  >
                    Adicionar
                  </button>
                </div>

                {daySlots.length === 0 ? (
                  <p className="modality-schedule-day-empty">Nenhuma aula neste dia.</p>
                ) : (
                  <div className="modality-schedule-slots-wrap">
                    <table className="modality-schedule-slots-table">
                      <thead>
                        <tr>
                          <th>Horário</th>
                          <th>{schedCopy.modalityWordCap}</th>
                          <th>{schedCopy.instructorWordCap}</th>
                          <th>Vagas</th>
                          <th>Status</th>
                          <th aria-label="Ações" />
                        </tr>
                      </thead>
                      <tbody>
                        {daySlots.map((t) => (
                          <tr key={t.id} className={t.active ? undefined : 'is-inactive'}>
                            <td className="modality-schedule-slot-time">
                              {t.startTime}–{t.endTime}
                            </td>
                            <td className="modality-schedule-slot-modality">{t.modality}</td>
                            <td>{t.instructorName ? `Prof. ${t.instructorName}` : '—'}</td>
                            <td className="modality-schedule-slot-capacity">{t.capacity}</td>
                            <td>
                              {t.active ? (
                                <span className="modality-schedule-status modality-schedule-status-active">
                                  Ativa
                                </span>
                              ) : (
                                <span className="modality-schedule-status modality-schedule-status-paused">
                                  Inativa
                                </span>
                              )}
                            </td>
                            <td className="modality-schedule-slot-actions">
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => openTemplateDraft(t)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm modality-schedule-delete"
                                onClick={() => removeTemplate(t.id)}
                              >
                                Excluir
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </CollapsibleScheduleSection>

      {!IS_HEALTH_PORTAL ? (
        <CollapsibleScheduleSection
          title="Exceções por data"
          summary={overridesSummary}
          expanded={overridesExpanded}
          onToggle={() => setOverridesExpanded((prev) => !prev)}
          className="modality-schedule-section-overrides"
          actions={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => openOverrideDraft(emptyOverride(sortedModalities))}
            >
              Nova exceção
            </button>
          }
        >
          {draftOverride ? (
            <OverrideForm
              draft={draftOverride}
              modalities={sortedModalities}
              templates={templates}
              instructors={instructors}
              healthSchedule={false}
              healthUnitProfessionals={healthUnitProfessionals}
              onRegisterInstructor={registerInstructor}
              onChange={setDraftOverride}
              onCancel={() => setDraftOverride(null)}
              onSubmit={upsertOverride}
            />
          ) : null}

          {overrides.length === 0 ? (
            <p className="modality-schedule-empty">Nenhuma exceção cadastrada.</p>
          ) : (
            <table className="modality-schedule-table">
              <thead>
                <tr>
                  <th>Data</th>
                  <th>Tipo</th>
                  <th>{schedCopy.modalityWordCap}</th>
                  <th>Horário</th>
                  <th>Detalhe</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {overrides.map((o) => (
                  <tr key={o.id}>
                    <td>{o.date}</td>
                    <td>{overrideKindLabel(o.kind)}</td>
                    <td>{o.modality}</td>
                    <td>
                      {o.kind === 'cancel'
                        ? '—'
                        : `${o.startTime}–${o.endTime}${o.capacity ? ` · ${o.capacity} vagas` : ''}`}
                    </td>
                    <td>
                      {o.kind !== 'extra' && o.slotTemplateId
                        ? `Faixa ${templates.find((t) => t.id === o.slotTemplateId)?.modality ?? o.slotTemplateId}`
                        : o.instructorName
                          ? `Prof. ${o.instructorName}`
                          : '—'}
                    </td>
                    <td>
                      <button type="button" className="btn-link" onClick={() => openOverrideDraft(o)}>
                        Editar
                      </button>
                      <button type="button" className="btn-link danger" onClick={() => removeOverride(o.id)}>
                        Excluir
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CollapsibleScheduleSection>
      ) : null}

      <div className="modality-schedule-footer">
        <span className="modality-schedule-save-hint">
          {saving ? 'Salvando…' : saveHint ?? 'Salvo na base de dados'}
        </span>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={saving || loading}
          onClick={() => void onSaveAll()}
        >
          Salvar agora
        </button>
      </div>
    </div>
  );
}

function DayReservasTable({ rows }: { rows: DayVagaFlowRow[] }) {
  return (
    <div className="modality-schedule-day-slots-wrap">
      <table className="modality-schedule-table modality-schedule-day-slots-table">
        <thead>
          <tr>
            <th>Horário</th>
            <th>{schedCopy.modalityWordCap}</th>
            <th>{schedCopy.instructorWordCap}</th>
            <th>Vaga</th>
            <th>Aluno</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className={
                row.statusVariant === 'available' && !row.holderName
                  ? 'modality-schedule-day-slot-empty'
                  : undefined
              }
            >
              {row.isFlowStart ? (
                <>
                  <td className="modality-schedule-slot-time" rowSpan={row.flowRowSpan}>
                    {row.startTime}–{row.endTime}
                  </td>
                  <td rowSpan={row.flowRowSpan}>{row.modality}</td>
                  <td rowSpan={row.flowRowSpan}>
                    {row.instructorName ? `Prof. ${row.instructorName}` : '—'}
                  </td>
                </>
              ) : null}
              <td className="modality-schedule-slot-capacity">{row.vagaLabel}</td>
              <td>{row.holderName ?? '—'}</td>
              <td>
                <span
                  className={`modality-schedule-vaga-status modality-schedule-vaga-status--${row.statusVariant}`}
                >
                  {row.statusLabel}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DayReservasCards({ rows }: { rows: DaySlotRow[] }) {
  return (
    <div className="modality-schedule-flow-cards">
      {rows.map((slot) => {
        const fillRatio = slot.capacity > 0 ? slot.booked / slot.capacity : 0;
        const isFull = slot.available === 0 && slot.booked > 0;

        return (
          <article key={slot.occurrenceKey} className="modality-schedule-flow-card">
            <header className="modality-schedule-flow-card-head">
              <div className="modality-schedule-flow-card-main">
                <div className="modality-schedule-flow-card-time">
                  {slot.startTime}–{slot.endTime}
                </div>
                <div className="modality-schedule-flow-card-meta">
                  <strong>{slot.modality}</strong>
                  {slot.instructorName ? (
                    <span>Prof. {slot.instructorName}</span>
                  ) : (
                    <span className="modality-schedule-flow-card-muted">{schedCopy.instructorEmpty}</span>
                  )}
                </div>
              </div>
              <div className="modality-schedule-flow-card-occupancy">
                <strong>
                  {slot.booked}/{slot.capacity}
                </strong>
                {slot.available > 0 ? (
                  <span>{slot.available} livre{slot.available === 1 ? '' : 's'}</span>
                ) : isFull ? (
                  <span className="modality-schedule-flow-card-full">Lotado</span>
                ) : null}
                <div className="modality-schedule-flow-card-bar" aria-hidden>
                  <div
                    className="modality-schedule-flow-card-bar-fill"
                    style={{ width: `${Math.round(fillRatio * 100)}%` }}
                  />
                </div>
              </div>
            </header>
            <ul className="modality-schedule-flow-card-roster">
              {slot.reservations.map((reservation, index) => {
                const { label, variant } = reservationDisplayStatus(
                  reservation,
                  slot.occurrenceDate,
                );
                return (
                  <li key={reservation.id}>
                    <span className="modality-schedule-flow-card-vaga">{index + 1}</span>
                    <span className="modality-schedule-flow-card-name">{reservation.holderName}</span>
                    <span
                      className={`modality-schedule-vaga-status modality-schedule-vaga-status--${variant}`}
                    >
                      {label}
                    </span>
                  </li>
                );
              })}
              {slot.booked === 0 ? (
                <li className="modality-schedule-flow-card-empty">
                  {slot.capacity} vagas disponíveis
                </li>
              ) : slot.available > 0 ? (
                <li className="modality-schedule-flow-card-empty">
                  +{' '}
                  {slot.available === 1
                    ? '1 vaga disponível'
                    : `${slot.available} vagas disponíveis`}
                </li>
              ) : null}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

function CollapsibleScheduleSection({
  title,
  summary,
  expanded,
  onToggle,
  actions,
  children,
  className,
}: {
  title: string;
  summary: string;
  expanded: boolean;
  onToggle: () => void;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`card modality-schedule-section modality-schedule-collapsible ${expanded ? 'is-expanded' : 'is-collapsed'} ${className ?? ''}`.trim()}
    >
      <div className="modality-schedule-section-head">
        <button
          type="button"
          className="modality-schedule-collapsible-trigger"
          onClick={onToggle}
          aria-expanded={expanded}
        >
          <span className="modality-schedule-collapsible-main">
            <span className="modality-schedule-collapsible-title-row">
              <span className="modality-schedule-collapsible-chevron" aria-hidden>
                {expanded ? '▾' : '▸'}
              </span>
              <h2 className="section-title">{title}</h2>
            </span>
            <p className="modality-schedule-section-lead">{summary}</p>
          </span>
        </button>
        {actions ? <div className="modality-schedule-section-actions">{actions}</div> : null}
      </div>
      {expanded ? <div className="modality-schedule-collapsible-body">{children}</div> : null}
    </section>
  );
}

function overrideKindLabel(kind: ModalitySlotOverride['kind']): string {
  if (kind === 'cancel') return 'Cancelar';
  if (kind === 'patch') return 'Alterar';
  return 'Extra';
}

function TemplateForm({
  draft,
  modalities,
  instructors,
  healthSchedule,
  healthUnitProfessionals,
  templateDraftDays,
  onToggleDraftDay,
  onSetDraftDays,
  onRegisterInstructor,
  onChange,
  onCancel,
  onSubmit,
}: {
  draft: ModalitySlotTemplate;
  modalities: string[];
  instructors: string[];
  healthSchedule: boolean;
  healthUnitProfessionals: ClinicProfessionalRow[];
  templateDraftDays: ModalitySlotTemplate['dayOfWeek'][];
  onToggleDraftDay: (day: ModalitySlotTemplate['dayOfWeek']) => void;
  onSetDraftDays: (days: ModalitySlotTemplate['dayOfWeek'][]) => void;
  onRegisterInstructor: (name: string) => void;
  onChange: (next: ModalitySlotTemplate) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const professionalOptions = healthSchedule
    ? displayNamesForSpecialty(healthUnitProfessionals, draft.modality)
    : [];

  const onModalityChange = (modality: string) => {
    if (healthSchedule) {
      onChange({
        ...draft,
        modality,
        capacity: 1,
        instructorName: pickProfessionalForSpecialty(
          healthUnitProfessionals,
          modality,
          draft.instructorName ?? '',
        ),
      });
      return;
    }
    onChange({ ...draft, modality });
  };

  const singleHealthProfessional =
    healthSchedule && professionalOptions.length === 1 ? professionalOptions[0]! : null;

  useEffect(() => {
    if (!singleHealthProfessional || draft.instructorName?.trim()) return;
    onChange({ ...draft, instructorName: singleHealthProfessional, capacity: 1 });
  }, [singleHealthProfessional, draft, onChange]);

  return (
    <div className="modality-schedule-form card-inner modality-schedule-template-form">
      <div className="modality-schedule-template-form-meta">
        <div className="field">
          <label>{schedCopy.modalityWordCap}</label>
          <select
            value={draft.modality}
            onChange={(ev) => onModalityChange(ev.target.value)}
          >
            {modalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="template-instructor">
            {healthSchedule ? schedCopy.instructorRequired : schedCopy.instructorOptional}
          </label>
          {healthSchedule ? (
            singleHealthProfessional ? (
              <p id="template-instructor" className="modality-schedule-pro-fixed">
                {singleHealthProfessional}
              </p>
            ) : (
              <HealthProfessionalSelect
                id="template-instructor"
                value={draft.instructorName ?? ''}
                options={professionalOptions}
                onChange={(name) => onChange({ ...draft, instructorName: name, capacity: 1 })}
              />
            )
          ) : (
            <InstructorField
              id="template-instructor"
              value={draft.instructorName ?? ''}
              instructors={instructors}
              onRegister={onRegisterInstructor}
              onChange={(name) => onChange({ ...draft, instructorName: name })}
            />
          )}
        </div>
      </div>

      <div className="modality-schedule-template-form-days">
        <div className="modality-schedule-template-form-days-head">
          <div className="modality-schedule-template-form-days-intro">
            <span className="modality-schedule-template-form-days-label">
              {schedCopy.weekdayMultiLabel}
            </span>
            <span className="modality-schedule-copy-hint">{schedCopy.repeatHint}</span>
          </div>
          <div className="modality-schedule-weekday-presets">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onSetDraftDays(WEEKDAY_ORDER.slice(0, 5))}
            >
              Seg–Sex
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => onSetDraftDays([...WEEKDAY_ORDER])}
            >
              Todos
            </button>
          </div>
        </div>
        <div
          className="modality-schedule-weekday-chips"
          role="group"
          aria-label={schedCopy.weekdayMultiLabel}
        >
          {WEEKDAY_ORDER.map((day) => {
            const selected = templateDraftDays.includes(day);
            return (
              <label
                key={day}
                className={
                  selected
                    ? 'modality-schedule-weekday-chip is-selected'
                    : 'modality-schedule-weekday-chip'
                }
                title={WEEKDAY_LABELS[day]}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={selected}
                  onChange={() => onToggleDraftDay(day)}
                />
                {WEEKDAY_CHIP_LABELS[day]}
              </label>
            );
          })}
        </div>
      </div>

      <div className="modality-schedule-template-form-footer">
        <div className="modality-schedule-time-pair">
          <label className="modality-schedule-time-label">
            <span>De</span>
            <input
              type="time"
              className="modality-schedule-time-input"
              value={draft.startTime}
              onChange={(ev) => onChange({ ...draft, startTime: ev.target.value })}
            />
          </label>
          <span className="modality-schedule-time-sep" aria-hidden>
            –
          </span>
          <label className="modality-schedule-time-label">
            <span>Até</span>
            <input
              type="time"
              className="modality-schedule-time-input"
              value={draft.endTime}
              onChange={(ev) => onChange({ ...draft, endTime: ev.target.value })}
            />
          </label>
        </div>
        {healthSchedule ? (
          <p className="modality-schedule-capacity-hint modality-schedule-capacity-hint--inline">
            {schedCopy.healthScheduleCapacityHint}
          </p>
        ) : (
          <label className="modality-schedule-capacity-inline">
            <span>Vagas</span>
            <input
              type="number"
              min={1}
              className="modality-schedule-capacity-input"
              value={draft.capacity}
              onChange={(ev) => onChange({ ...draft, capacity: Number(ev.target.value) })}
            />
          </label>
        )}
        <div className="modality-schedule-form-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={onSubmit}>
            {templateDraftDays.length > 1
              ? `Aplicar em ${templateDraftDays.length} dias`
              : 'Aplicar'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

function OverrideForm({
  draft,
  modalities,
  templates,
  instructors,
  healthSchedule,
  healthUnitProfessionals,
  onRegisterInstructor,
  onChange,
  onCancel,
  onSubmit,
}: {
  draft: ModalitySlotOverride;
  modalities: string[];
  templates: ModalitySlotTemplate[];
  instructors: string[];
  healthSchedule: boolean;
  healthUnitProfessionals: ClinicProfessionalRow[];
  onRegisterInstructor: (name: string) => void;
  onChange: (next: ModalitySlotOverride) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const professionalOptions = healthSchedule
    ? displayNamesForSpecialty(healthUnitProfessionals, draft.modality)
    : [];

  const onModalityChange = (modality: string) => {
    if (healthSchedule && draft.kind !== 'cancel') {
      onChange({
        ...draft,
        modality,
        capacity: 1,
        instructorName: pickProfessionalForSpecialty(
          healthUnitProfessionals,
          modality,
          draft.instructorName ?? '',
        ),
      });
      return;
    }
    onChange({ ...draft, modality });
  };

  return (
    <div className="modality-schedule-form card-inner">
      <div className="form-grid form-grid-2">
        <div className="field">
          <label>Data</label>
          <input
            type="date"
            value={draft.date}
            onChange={(ev) => onChange({ ...draft, date: ev.target.value })}
          />
        </div>
        <div className="field">
          <label>Tipo</label>
          <select
            value={draft.kind}
            onChange={(ev) =>
              onChange({ ...draft, kind: ev.target.value as ModalitySlotOverride['kind'] })
            }
          >
            <option value="cancel">Cancelar aula recorrente</option>
            <option value="patch">Alterar ocorrência</option>
            <option value="extra">Aula extra</option>
          </select>
        </div>
        {draft.kind !== 'extra' ? (
          <div className="field">
            <label>Faixa recorrente</label>
            <select
              value={draft.slotTemplateId ?? ''}
              onChange={(ev) => {
                const tpl = templates.find((t) => t.id === ev.target.value);
                onChange({
                  ...draft,
                  slotTemplateId: ev.target.value || undefined,
                  modality: tpl?.modality ?? draft.modality,
                  startTime: tpl?.startTime ?? draft.startTime,
                  endTime: tpl?.endTime ?? draft.endTime,
                  instructorName: tpl?.instructorName ?? draft.instructorName,
                  capacity: healthSchedule ? 1 : (tpl?.capacity ?? draft.capacity),
                });
              }}
            >
              <option value="">Selecione…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {WEEKDAY_LABELS[t.dayOfWeek]} · {t.modality} · {t.startTime}–{t.endTime}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        <div className="field">
          <label>{schedCopy.modalityWordCap}</label>
          <select
            value={draft.modality}
            onChange={(ev) => onModalityChange(ev.target.value)}
          >
            {modalities.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        {draft.kind !== 'cancel' ? (
          <>
            <div className="field">
              <label htmlFor="override-instructor">
                {healthSchedule ? schedCopy.instructorRequired : schedCopy.instructorOptional}
              </label>
              {healthSchedule ? (
                <HealthProfessionalSelect
                  id="override-instructor"
                  value={draft.instructorName ?? ''}
                  options={professionalOptions}
                  onChange={(name) => onChange({ ...draft, instructorName: name, capacity: 1 })}
                />
              ) : (
                <InstructorField
                  id="override-instructor"
                  value={draft.instructorName ?? ''}
                  instructors={instructors}
                  onRegister={onRegisterInstructor}
                  onChange={(name) => onChange({ ...draft, instructorName: name })}
                />
              )}
            </div>
            {healthSchedule ? (
              <div className="field field-span-2">
                <p className="modality-schedule-capacity-hint">{schedCopy.healthScheduleCapacityHint}</p>
              </div>
            ) : (
              <div className="field">
                <label>Vagas</label>
                <input
                  type="number"
                  min={1}
                  value={draft.capacity ?? 10}
                  onChange={(ev) => onChange({ ...draft, capacity: Number(ev.target.value) })}
                />
              </div>
            )}
            <div className="field">
              <label>De</label>
              <input
                type="time"
                value={draft.startTime}
                onChange={(ev) => onChange({ ...draft, startTime: ev.target.value })}
              />
            </div>
            <div className="field">
              <label>Até</label>
              <input
                type="time"
                value={draft.endTime}
                onChange={(ev) => onChange({ ...draft, endTime: ev.target.value })}
              />
            </div>
          </>
        ) : null}
      </div>
      <div className="modality-schedule-form-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={onSubmit}>
          Aplicar
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  );
}
