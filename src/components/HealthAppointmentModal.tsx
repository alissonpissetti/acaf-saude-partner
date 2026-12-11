import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  createHealthAppointment,
  fetchHealthCalendarConnections,
  fetchHealthAvailability,
  type HealthFreeSlot,
} from '../api/healthCalendar';
import {
  digitsOnly,
  formatCpfMask,
  formatMobileMask,
  isValidCpfDigits,
  isValidEmail,
  isValidMobileDigits,
} from '../data/brazilPersonInput';
import { formatCalendarDayLabel } from '../data/modalityCalendar';
import { schedulePortalCopy } from '../data/portalCopy';
import { useFlash } from '../flashContext';
import {
  emptyHealthAppointmentPatient,
  HealthPatientPicker,
  type HealthAppointmentPatientForm,
} from './HealthPatientPicker';
import { Modal } from './Modal';

const copy = schedulePortalCopy;

export type HealthAppointmentPresetSlot = {
  startTime: string;
  endTime: string;
  modality?: string;
  openWindow?: boolean;
};

type Props = {
  unitId: string;
  date: string;
  specialties: string[];
  open: boolean;
  presetSlot?: HealthAppointmentPresetSlot | null;
  onClose: () => void;
  onCreated: (result: {
    googleCalendarSynced?: boolean;
    occurrenceDate: string;
    startTime: string;
    endTime: string;
  }) => void;
};

function slotKeyOf(s: HealthFreeSlot): string {
  return `${s.occurrenceDate}|${s.startTime}|${s.endTime}`;
}

function slotToIso(date: string, time: string): string {
  return new Date(`${date}T${time}:00-03:00`).toISOString();
}

export function HealthAppointmentModal({
  unitId,
  date,
  specialties,
  open,
  presetSlot = null,
  onClose,
  onCreated,
}: Props) {
  const flash = useFlash();
  const patientNameId = useId();
  const patientPhoneId = useId();
  const patientEmailId = useId();
  const patientCpfId = useId();
  const specialtyId = useId();
  const notesId = useId();
  const [slots, setSlots] = useState<HealthFreeSlot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotKey, setSlotKey] = useState('');
  const [patient, setPatient] = useState<HealthAppointmentPatientForm>(emptyHealthAppointmentPatient);
  const [specialty, setSpecialty] = useState(specialties[0] ?? '');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [googlePrimaryActive, setGooglePrimaryActive] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPatient(emptyHealthAppointmentPatient());
    setLoadingSlots(true);
    void Promise.all([
      fetchHealthAvailability(unitId, date, date),
      fetchHealthCalendarConnections().catch(() => []),
    ])
      .then(([list, connections]) => {
        const daySlots = list.filter((s) => s.occurrenceDate === date);
        setSlots(daySlots);
        let nextKey = daySlots[0] ? slotKeyOf(daySlots[0]) : '';
        if (presetSlot) {
          const match =
            daySlots.find(
              (s) =>
                s.startTime === presetSlot.startTime && s.endTime === presetSlot.endTime,
            ) ?? daySlots.find((s) => s.startTime === presetSlot.startTime);
          if (match) nextKey = slotKeyOf(match);
        }
        setSlotKey(nextKey);
        const presetModality = presetSlot?.modality?.trim();
        if (presetModality) {
          setSpecialty(
            specialties.some((m) => m.toLowerCase() === presetModality.toLowerCase())
              ? specialties.find((m) => m.toLowerCase() === presetModality.toLowerCase())!
              : presetModality,
          );
        }
        setGooglePrimaryActive(
          connections.some(
            (c) => c.provider === 'google' && c.status === 'active' && c.isPrimaryGoogle,
          ),
        );
      })
      .catch((e) => {
        flash.error(e instanceof Error ? e.message : 'Erro ao carregar horários.');
        setSlots([]);
        setGooglePrimaryActive(false);
      })
      .finally(() => setLoadingSlots(false));
  }, [open, unitId, date, flash, presetSlot, specialties]);

  useEffect(() => {
    if (specialties.length && !specialty) setSpecialty(specialties[0] ?? '');
  }, [specialties, specialty]);

  const selected = slots.find((s) => slotKeyOf(s) === slotKey);
  const presetOnList =
    presetSlot &&
    slots.some(
      (s) => s.startTime === presetSlot.startTime && s.endTime === presetSlot.endTime,
    );
  const openWindowBooking =
    Boolean(presetSlot?.openWindow) ||
    (Boolean(presetSlot?.startTime && presetSlot?.endTime) &&
      !loadingSlots &&
      !presetOnList);

  async function submit(e: FormEvent) {
    e.preventDefault();
    e.stopPropagation();
    const booking =
      openWindowBooking && presetSlot
        ? {
            occurrenceDate: date,
            startTime: presetSlot.startTime,
            endTime: presetSlot.endTime,
            modality: presetSlot.modality ?? '',
          }
        : selected;
    if (!booking) {
      flash.error('Selecione um horário livre.');
      return;
    }
    const name = patient.name.trim();
    if (name.length < 2) {
      flash.error('Informe o paciente.');
      return;
    }
    let phoneDigits = digitsOnly(patient.phone, 11);
    let cpfDigits = digitsOnly(patient.cpf, 11);
    if (phoneDigits && !isValidMobileDigits(phoneDigits)) {
      if (phoneDigits.length < 11) phoneDigits = '';
      else {
        flash.error(copy.newAppointmentPatientPhoneInvalid ?? 'Telefone inválido.');
        return;
      }
    }
    if (cpfDigits && !isValidCpfDigits(cpfDigits)) {
      if (cpfDigits.length < 11) cpfDigits = '';
      else {
        flash.error(copy.newAppointmentPatientCpfInvalid ?? 'CPF inválido.');
        return;
      }
    }

    const emailTrim = patient.email.trim();
    if (emailTrim && !isValidEmail(emailTrim)) {
      flash.error(copy.newAppointmentPatientEmailInvalid ?? 'E-mail inválido.');
      return;
    }

    const specialtyValue = specialty.trim();
    if (specialties.length > 0) {
      if (!specialtyValue) {
        flash.error(copy.newAppointmentSpecialtyRequired ?? 'Selecione a especialidade.');
        return;
      }
    }

    setSaving(true);
    try {
      const created = await createHealthAppointment(unitId, {
        startAt: slotToIso(booking.occurrenceDate, booking.startTime),
        endAt: slotToIso(booking.occurrenceDate, booking.endTime),
        patientName: name,
        patientUserId: patient.userId ?? undefined,
        patientPhone: phoneDigits || undefined,
        patientEmail: emailTrim || undefined,
        patientCpf: cpfDigits || undefined,
        specialty: specialtyValue || booking.modality,
        notes: notes.trim() || undefined,
      });
      if (created.googleCalendarSynced) {
        flash.success(copy.appointmentCreatedGoogleToast || copy.appointmentCreatedToast);
      } else if (googlePrimaryActive) {
        flash.error(copy.appointmentCreatedGoogleMissedToast || copy.appointmentCreatedToast);
      } else {
        flash.success(copy.appointmentCreatedToast);
      }
      onCreated({
        googleCalendarSynced: created.googleCalendarSynced,
        occurrenceDate: booking.occurrenceDate,
        startTime: booking.startTime,
        endTime: booking.endTime,
      });
      onClose();
      setPatient(emptyHealthAppointmentPatient());
      setNotes('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao agendar.';
      if (/contato novo|telefone, e-mail ou CPF/i.test(msg)) {
        flash.error(
          'A API em execução está desatualizada. Reinicie o acaf-api com o código mais recente.',
        );
        return;
      }
      flash.error(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={copy.newAppointmentTitle}
      onClose={onClose}
      panelClassName="health-appointment-settings-modal"
    >
      <p className="modality-schedule-section-lead health-appointment-modal-lead">
        {openWindowBooking ? copy.newAppointmentOpenWindowLead : copy.newAppointmentLead}
      </p>

      <p className="health-appointment-modal-date">
        <span className="health-appointment-modal-date-label">Dia</span>
        {formatCalendarDayLabel(date)}
      </p>

      {googlePrimaryActive ? (
        <p className="health-appointment-modal-google-hint">{copy.newAppointmentGoogleHint}</p>
      ) : (
        <p className="health-appointment-modal-google-hint health-appointment-modal-google-hint--muted">
          {copy.newAppointmentGoogleOffHint}
        </p>
      )}

      {loadingSlots ? (
        <p className="modality-schedule-empty">{copy.newAppointmentSlotsLoading}</p>
      ) : !openWindowBooking && slots.length === 0 ? (
        <p className="modality-schedule-empty">{copy.newAppointmentNoSlots}</p>
      ) : (
        <form className="health-appointment-form" noValidate onSubmit={(e) => void submit(e)}>
          {openWindowBooking && presetSlot ? (
            <fieldset className="health-appointment-fieldset">
              <legend className="health-appointment-legend">
                {copy.newAppointmentOpenWindowLegend}
              </legend>
              <FixedOpenWindowSlotChip
                startTime={presetSlot.startTime}
                endTime={presetSlot.endTime}
              />
            </fieldset>
          ) : (
            <fieldset className="health-appointment-fieldset">
              <legend className="health-appointment-legend">{copy.newAppointmentSlotLegend}</legend>
              <div
                className="health-appointment-slot-grid"
                role="radiogroup"
                aria-label={copy.newAppointmentSlotLegend}
              >
                {slots.map((s) => {
                  const key = slotKeyOf(s);
                  const active = key === slotKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      className={`health-appointment-slot-chip ${active ? 'is-active' : ''}`}
                      onClick={() => setSlotKey(key)}
                    >
                      <span className="health-appointment-slot-chip-time">
                        {s.startTime}–{s.endTime}
                      </span>
                      <span className="health-appointment-slot-chip-mod">{s.modality}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="health-appointment-form-grid">
            <div className="field health-appointment-field health-appointment-field--full">
              <label htmlFor={patientNameId}>Paciente</label>
              <HealthPatientPicker
                unitId={unitId}
                inputId={patientNameId}
                disabled={saving}
                value={patient}
                onChange={setPatient}
              />
            </div>

            <div className="field health-appointment-field">
              <label htmlFor={patientPhoneId}>
                {copy.newAppointmentPatientPhoneOptional ?? 'Telefone (opcional)'}
              </label>
              <input
                id={patientPhoneId}
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="(11) 99999-9999"
                value={patient.phone}
                onChange={(ev) =>
                  setPatient({
                    ...patient,
                    phone: formatMobileMask(ev.target.value),
                  })
                }
              />
            </div>

            <div className="field health-appointment-field">
              <label htmlFor={patientEmailId}>
                {copy.newAppointmentPatientEmailOptional ?? 'E-mail (opcional)'}
              </label>
              <input
                id={patientEmailId}
                type="text"
                inputMode="email"
                autoComplete="email"
                placeholder="email@exemplo.com"
                value={patient.email}
                onChange={(ev) => setPatient({ ...patient, email: ev.target.value })}
              />
            </div>

            <div className="field health-appointment-field">
              <label htmlFor={patientCpfId}>
                {copy.newAppointmentPatientCpfOptional ?? 'CPF (opcional)'}
              </label>
              <input
                id={patientCpfId}
                type="text"
                inputMode="numeric"
                autoComplete="off"
                placeholder="000.000.000-00"
                value={patient.cpf}
                onChange={(ev) =>
                  setPatient({
                    ...patient,
                    cpf: formatCpfMask(ev.target.value),
                  })
                }
              />
            </div>

            {specialties.length > 0 ? (
              <div className="field health-appointment-field health-appointment-field--full">
                <label htmlFor={specialtyId}>
                  {copy.modalityWordCap} <span className="health-appointment-required">*</span>
                </label>
                <select
                  id={specialtyId}
                  value={specialty}
                  onChange={(ev) => setSpecialty(ev.target.value)}
                >
                  {specialties.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="field health-appointment-field health-appointment-field--full">
              <label htmlFor={notesId}>Observações</label>
              <textarea
                id={notesId}
                className="health-appointment-notes"
                rows={2}
                placeholder="Informações para a consulta"
                value={notes}
                onChange={(ev) => setNotes(ev.target.value)}
              />
            </div>
          </div>

          <div className="health-appointment-modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || (!openWindowBooking && !selected)}
            >
              {saving
                ? copy.newAppointmentSaving
                : googlePrimaryActive
                  ? copy.newAppointmentSubmitGoogle
                  : copy.newAppointmentSubmit}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function FixedOpenWindowSlotChip({
  startTime,
  endTime,
}: {
  startTime: string;
  endTime: string;
}) {
  return (
    <div className="health-appointment-slot-chip is-active health-appointment-open-window-chip">
      <span className="health-appointment-slot-chip-time">
        {startTime}–{endTime}
      </span>
      <span className="health-appointment-slot-chip-mod">Fora da grade</span>
    </div>
  );
}