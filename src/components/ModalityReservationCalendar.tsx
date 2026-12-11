import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  buildMonthGrid,
  calendarWeekdayLabels,
  formatCalendarDayLabel,
  formatMonthLabel,
  shiftMonth,
  type CalendarCell,
} from '../data/modalityCalendar';
import './ModalityReservationCalendar.css';

export type CalendarDayAppointment = {
  time: string;
  label: string;
  kind?: 'appointment' | 'slot';
};

type Props = {
  monthKey: string;
  selectedDate: string;
  countsByDate: Map<string, number>;
  /** Consultas Movly (saúde): lista compacta no dia do mês. */
  appointmentsByDate?: Map<string, CalendarDayAppointment[]>;
  loading?: boolean;
  onMonthChange: (monthKey: string) => void;
  onSelectDate: (date: string) => void;
  /** Abre a visão dia na data (ex.: botão «Ver dia completo» no popover). */
  onOpenDayView?: (date: string) => void;
};

export function ModalityReservationCalendar({
  monthKey,
  selectedDate,
  countsByDate,
  appointmentsByDate,
  loading = false,
  onMonthChange,
  onSelectDate,
  onOpenDayView,
}: Props) {
  const cells = buildMonthGrid(monthKey);
  const weekdays = calendarWeekdayLabels();
  const [expandedDate, setExpandedDate] = useState<string | null>(null);
  const compactMonth = appointmentsByDate !== undefined;

  useEffect(() => {
    setExpandedDate(null);
  }, [monthKey]);

  return (
    <div className={`modality-calendar ${compactMonth ? 'modality-calendar--compact' : ''} ${loading ? 'is-loading' : ''}`}>
      <div className="modality-calendar-toolbar">
        <button
          type="button"
          className="btn btn-secondary btn-sm modality-calendar-nav"
          onClick={() => onMonthChange(shiftMonth(monthKey, -1))}
          aria-label="Mês anterior"
        >
          ‹
        </button>
        <strong className="modality-calendar-month">{formatMonthLabel(monthKey)}</strong>
        <button
          type="button"
          className="btn btn-secondary btn-sm modality-calendar-nav"
          onClick={() => onMonthChange(shiftMonth(monthKey, 1))}
          aria-label="Próximo mês"
        >
          ›
        </button>
      </div>

      {compactMonth ? (
        <div className="modality-calendar-legend" aria-hidden>
          <span className="modality-calendar-legend-item">
            <span className="modality-calendar-legend-dot is-slot" />
            Horários
          </span>
          <span className="modality-calendar-legend-item">
            <span className="modality-calendar-legend-dot is-appt" />
            Consultas
          </span>
        </div>
      ) : null}

      <div className="modality-calendar-grid" role="grid" aria-label={`Calendário de ${formatMonthLabel(monthKey)}`}>
        <div className="modality-calendar-weekdays" role="row">
          {weekdays.map((label, index) => (
            <div
              key={label}
              className={[
                'modality-calendar-weekday',
                index >= 5 ? 'is-weekend' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              role="columnheader"
            >
              <span className="modality-calendar-weekday-label">{label}</span>
            </div>
          ))}
        </div>
        <div className="modality-calendar-days" role="rowgroup">
        {cells.map((cell, index) => (
          <CalendarDayCell
            key={cell.date}
            cell={cell}
            cellIndex={index}
            compact={compactMonth}
            count={countsByDate.get(cell.date) ?? 0}
            appointments={appointmentsByDate?.get(cell.date) ?? []}
            selected={cell.date === selectedDate}
            expanded={expandedDate === cell.date}
            onExpand={() => setExpandedDate(cell.date)}
            onCollapse={() => setExpandedDate(null)}
            onSelect={() => {
              setExpandedDate(null);
              onSelectDate(cell.date);
            }}
            onOpenDayView={
              onOpenDayView
                ? () => {
                    setExpandedDate(null);
                    onOpenDayView(cell.date);
                  }
                : undefined
            }
          />
        ))}
        </div>
      </div>

      <p className="modality-calendar-selected-label">
        Dia selecionado: <strong>{formatCalendarDayLabel(selectedDate)}</strong>
      </p>
    </div>
  );
}

const MAX_DOTS_IN_CELL = 6;

function summarizeAppointments(appointments: CalendarDayAppointment[]) {
  let slotCount = 0;
  let apptCount = 0;
  for (const a of appointments) {
    if (a.kind === 'appointment') apptCount += 1;
    else slotCount += 1;
  }
  const times = appointments.map((a) => a.time).sort((a, b) => a.localeCompare(b));
  const timeRange =
    times.length > 1 ? `${times[0]}–${times[times.length - 1]}` : times[0];
  return { slotCount, apptCount, total: appointments.length, timeRange };
}

function CalendarDayCell({
  cell,
  cellIndex,
  compact,
  count,
  appointments,
  selected,
  expanded,
  onExpand,
  onCollapse,
  onSelect,
  onOpenDayView,
}: {
  cell: CalendarCell;
  cellIndex: number;
  compact: boolean;
  count: number;
  appointments: CalendarDayAppointment[];
  selected: boolean;
  expanded: boolean;
  onExpand: () => void;
  onCollapse: () => void;
  onSelect: () => void;
  onOpenDayView?: () => void;
}) {
  const popoverId = useId();
  const popoverRef = useRef<HTMLDivElement>(null);
  const dayNumber = Number(cell.date.slice(8, 10));
  const summary = summarizeAppointments(appointments);
  const hasActivity = compact ? summary.total > 0 : count > 0;
  const displayCount = compact ? summary.total : count;
  const popoverAbove = cellIndex >= 28;

  useEffect(() => {
    if (!expanded) return;
    const onDocPointer = (ev: MouseEvent) => {
      const el = popoverRef.current;
      if (el && !el.contains(ev.target as Node)) onCollapse();
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onCollapse();
    };
    document.addEventListener('mousedown', onDocPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [expanded, onCollapse]);

  const openDetails = (ev: ReactMouseEvent | ReactKeyboardEvent) => {
    ev.preventDefault();
    ev.stopPropagation();
    onExpand();
  };

  return (
    <div
      ref={popoverRef}
      className={['modality-calendar-day-wrap', expanded ? 'is-popover-open' : ''].filter(Boolean).join(' ')}
    >
      <button
        type="button"
        role="gridcell"
        className={[
          'modality-calendar-day',
          compact ? 'is-compact' : '',
          !cell.inMonth ? 'is-outside' : '',
          cell.isToday ? 'is-today' : '',
          selected ? 'is-selected' : '',
          hasActivity ? 'has-activity' : '',
          summary.apptCount > 0 ? 'has-appointments' : '',
          summary.slotCount > 0 && summary.apptCount === 0 ? 'has-slots-only' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={onSelect}
        aria-pressed={selected}
        aria-expanded={expanded}
        aria-controls={summary.total > 0 ? popoverId : undefined}
        aria-label={`${dayNumber}${
          displayCount > 0
            ? `, ${displayCount} item${displayCount === 1 ? '' : 'ns'} na agenda`
            : ', sem horários'
        }`}
      >
        <span className="modality-calendar-day-num">{dayNumber}</span>

        {compact && summary.total > 0 ? (
          <span className="modality-calendar-day-compact">
            <span className="modality-calendar-day-dots" aria-hidden>
              {appointments.slice(0, MAX_DOTS_IN_CELL).map((appt, i) => (
                <span
                  key={`${appt.kind}-${appt.time}-${i}`}
                  className={appt.kind === 'appointment' ? 'is-appt' : 'is-slot'}
                />
              ))}
              {summary.total > MAX_DOTS_IN_CELL ? (
                <span className="modality-calendar-day-dots-more">+</span>
              ) : null}
            </span>
            <span className="modality-calendar-day-meta">
              {summary.apptCount > 0 ? (
                <span className="modality-calendar-day-meta-line is-appt">
                  {summary.apptCount} consulta{summary.apptCount === 1 ? '' : 's'}
                </span>
              ) : null}
              {summary.slotCount > 0 ? (
                <span className="modality-calendar-day-meta-line is-slot">
                  {summary.slotCount} horário{summary.slotCount === 1 ? '' : 's'}
                </span>
              ) : null}
            </span>
            {summary.timeRange ? (
              <span className="modality-calendar-day-range">{summary.timeRange}</span>
            ) : null}
            <span
              role="button"
              tabIndex={0}
              className="modality-calendar-day-details-link"
              onClick={openDetails}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') openDetails(ev);
              }}
            >
              Ver tudo
            </span>
          </span>
        ) : !compact && count > 0 ? (
          <span className="modality-calendar-day-count">{count}</span>
        ) : null}
      </button>

      {expanded && appointments.length > 0 ? (
        <div
          id={popoverId}
          className={[
            'modality-calendar-day-popover',
            popoverAbove ? 'is-above' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="dialog"
          aria-label={`Agenda de ${formatCalendarDayLabel(cell.date)}`}
          onMouseDown={(ev) => ev.stopPropagation()}
        >
          <header className="modality-calendar-day-popover-head">
            <strong>{formatCalendarDayLabel(cell.date)}</strong>
            <button type="button" className="btn btn-ghost btn-sm" onClick={onCollapse} aria-label="Fechar">
              ×
            </button>
          </header>
          <ul className="modality-calendar-day-popover-list">
            {appointments.map((appt) => (
              <li key={`${appt.kind ?? 'appointment'}-${appt.time}-${appt.label}`}>
                <DayAppointmentChip appt={appt} />
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-ghost btn-sm modality-calendar-day-popover-day"
            onClick={() => (onOpenDayView ?? onSelect)()}
          >
            Ver dia completo
          </button>
        </div>
      ) : null}
    </div>
  );
}

function DayAppointmentChip({ appt }: { appt: CalendarDayAppointment }) {
  return (
    <span
      className={['modality-calendar-day-appt', appt.kind === 'slot' ? 'is-slot' : ''].filter(Boolean).join(' ')}
    >
      <span className="modality-calendar-day-appt-time">{appt.time}</span>
      {appt.label}
    </span>
  );
}