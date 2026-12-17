import { useEffect, useRef, useState } from 'react';
import { checkInHealthAppointment } from '../api/healthCalendar';
import type { HealthAppointmentAttendance } from '../data/healthSlotBookings';
import './ConsultationCheckIn.css';

type Phase = 'before' | 'open' | 'closed';

/** Mesma janela da API: 1 h antes do início até 1 h após o fim (inclusiva). */
export function attendanceCheckInPhase(a: HealthAppointmentAttendance, nowMs = Date.now()): Phase {
  const opens = a.checkInOpensAt
    ? new Date(a.checkInOpensAt).getTime()
    : new Date(a.startAt).getTime() - 60 * 60 * 1000;
  const closes = a.checkInClosesAt
    ? new Date(a.checkInClosesAt).getTime()
    : new Date(a.endAt).getTime() + 60 * 60 * 1000;
  if (nowMs < opens) return 'before';
  if (nowMs > closes) return 'closed';
  return 'open';
}

function hmSaoPaulo(iso: string | undefined): string {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

function useNowTicker(ms = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}

/** Situação do atendimento + botão de leitura do QR no atendimento atual. */
export function AppointmentAttendanceControls({
  appointmentId,
  patientName,
  attendance,
  onConfirmed,
}: {
  appointmentId: string;
  patientName: string;
  attendance?: HealthAppointmentAttendance;
  onConfirmed: () => void | Promise<void>;
}) {
  const now = useNowTicker();
  const [open, setOpen] = useState(false);
  if (!attendance) return null;
  const { status, paid } = attendance;

  if (status === 'checked_in') {
    return (
      <p className="consult-attendance consult-attendance--ok">
        <span className="consult-attendance-badge">Atendimento confirmado</span>
      </p>
    );
  }
  if (status === 'no_show') {
    return (
      <p className="consult-attendance consult-attendance--refunded">
        <span className="consult-attendance-badge">Não realizado · pagamento estornado</span>
      </p>
    );
  }
  if (status !== 'confirmed' || !paid) return null;

  const phase = attendanceCheckInPhase(attendance, now);
  if (phase === 'before') {
    return (
      <p className="consult-attendance consult-attendance--muted">
        Check-in pelo QR a partir das {hmSaoPaulo(attendance.checkInOpensAt)}
      </p>
    );
  }
  if (phase === 'closed') {
    return (
      <p className="consult-attendance consult-attendance--refunded">
        <span className="consult-attendance-badge">Sem check-in · estorno ao paciente em processamento</span>
      </p>
    );
  }
  return (
    <div className="consult-attendance consult-attendance--open">
      <button
        type="button"
        className="consult-attendance-qr-btn"
        onClick={(ev) => {
          ev.stopPropagation();
          setOpen(true);
        }}
      >
        Ler QR e confirmar atendimento
      </button>
      <span className="consult-attendance-hint">
        Check-in até {hmSaoPaulo(attendance.checkInClosesAt)}. Sem confirmação, o pagamento é estornado ao paciente.
      </span>
      {open ? (
        <ConsultationCheckInModal
          appointmentId={appointmentId}
          patientName={patientName}
          closesAt={attendance.checkInClosesAt}
          onClose={() => setOpen(false)}
          onConfirmed={async () => {
            setOpen(false);
            await onConfirmed();
          }}
        />
      ) : null}
    </div>
  );
}

type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue: string }[]>;
};

export function ConsultationCheckInModal({
  appointmentId,
  patientName,
  closesAt,
  onClose,
  onConfirmed,
}: {
  appointmentId: string;
  patientName: string;
  closesAt?: string;
  onClose: () => void;
  onConfirmed: () => void | Promise<void>;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [cameraState, setCameraState] = useState<'off' | 'starting' | 'on' | 'unsupported' | 'denied'>('off');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const submittingRef = useRef(false);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  useEffect(() => () => stopCamera(), []);

  async function submit(raw: string) {
    const value = raw.trim();
    if (!value || submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await checkInHealthAppointment(appointmentId, value);
      stopCamera();
      setSuccess(r.message);
      window.setTimeout(() => void onConfirmed(), 900);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível confirmar o atendimento.');
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }

  async function startCamera() {
    const Detector = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => BarcodeDetectorLike })
      .BarcodeDetector;
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('unsupported');
      return;
    }
    setCameraState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return;
      video.srcObject = stream;
      await video.play();
      setCameraState('on');
      const detector = new Detector({ formats: ['qr_code'] });
      const loop = async () => {
        if (!streamRef.current || submittingRef.current) {
          if (streamRef.current) window.setTimeout(() => void loop(), 400);
          return;
        }
        try {
          const found = await detector.detect(video);
          const value = found[0]?.rawValue?.trim();
          if (value) {
            setCode(value);
            await submit(value);
          }
        } catch {
          /* frame sem QR */
        }
        if (streamRef.current) window.setTimeout(() => void loop(), 300);
      };
      void loop();
    } catch {
      stopCamera();
      setCameraState('denied');
    }
  }

  return (
    <div
      className="consult-checkin-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar atendimento pelo QR"
      onClick={(ev) => {
        ev.stopPropagation();
        if (ev.target === ev.currentTarget && !busy) onClose();
      }}
    >
      <div className="consult-checkin-modal" onClick={(ev) => ev.stopPropagation()}>
        <h3>Confirmar atendimento</h3>
        <p className="consult-checkin-sub">
          <strong>{patientName}</strong> — leia o QR da consulta no app do paciente ou digite o código mostrado abaixo do QR.
          {closesAt ? <> Check-in até {hmSaoPaulo(closesAt)}.</> : null}
        </p>
        {success ? (
          <p className="consult-checkin-success" role="status">{success}</p>
        ) : (
          <>
            <div className="consult-checkin-camera">
              <video ref={videoRef} muted playsInline hidden={cameraState !== 'on'} />
              {cameraState === 'off' || cameraState === 'denied' || cameraState === 'unsupported' ? (
                <button type="button" className="consult-checkin-secondary" onClick={() => void startCamera()}>
                  Usar a câmera
                </button>
              ) : null}
              {cameraState === 'starting' ? <span>Abrindo câmera…</span> : null}
              {cameraState === 'unsupported' ? (
                <span className="consult-checkin-muted">
                  Este navegador não lê QR pela câmera. Use um leitor de QR ou digite o código.
                </span>
              ) : null}
              {cameraState === 'denied' ? (
                <span className="consult-checkin-muted">Câmera indisponível ou sem permissão.</span>
              ) : null}
            </div>
            <form
              className="consult-checkin-form"
              onSubmit={(ev) => {
                ev.preventDefault();
                void submit(code);
              }}
            >
              <label htmlFor={'consult-code-' + appointmentId}>Código do QR ou código abaixo do QR</label>
              <input
                id={'consult-code-' + appointmentId}
                autoFocus
                autoComplete="off"
                placeholder="Código abaixo do QR (ex.: MXOT-CS30) ou CONS-…"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                disabled={busy}
              />
              {error ? <p className="consult-checkin-error" role="alert">{error}</p> : null}
              <div className="consult-checkin-actions">
                <button type="button" className="consult-checkin-secondary" onClick={onClose} disabled={busy}>
                  Fechar
                </button>
                <button type="submit" className="consult-checkin-primary" disabled={busy || !code.trim()}>
                  {busy ? 'Confirmando…' : 'Confirmar atendimento'}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

