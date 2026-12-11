/** Esqueleto com a mesma estrutura da agenda hora a hora (visão dia saúde). */
export function HealthDayAgendaSkeleton() {
  const hours = Array.from({ length: 15 }, (_, index) => index + 6);

  return (
    <div
      className="health-day-hour-grid health-day-agenda-skeleton"
      aria-busy="true"
      aria-label="Carregando agenda do dia"
    >
      {hours.map((hour) => {
        const condensed = hour < 6 || hour >= 21;
        const rowCount = hour % 3 === 0 ? 2 : 1;
        return (
          <section
            key={hour}
            className={
              condensed
                ? 'health-day-hour-block is-condensed'
                : 'health-day-hour-block'
            }
          >
            <h4 className="health-day-hour-label">{hourRangeLabel(hour)}</h4>
            <ul className="health-day-hour-segments">
              {Array.from({ length: rowCount }, (_, rowIndex) => (
                <li
                  key={rowIndex}
                  className="health-day-timeline-item health-day-timeline-item--in-hour-block health-day-agenda-skeleton-row"
                >
                  <div className="health-day-timeline-status">
                    <div
                      className={`health-skeleton-line health-day-agenda-skeleton-badge${
                        rowIndex === 1 ? ' health-day-agenda-skeleton-badge--alt' : ''
                      }`}
                    />
                  </div>
                  <div className="health-day-timeline-body">
                    <motionLine className="health-day-agenda-skeleton-title" />
                    {rowIndex === 0 ? (
                      <motionLine className="health-day-agenda-skeleton-sub" />
                    ) : null}
                  </div>
                  <div className="health-day-timeline-actions" aria-hidden>
                    {rowIndex === 0 ? (
                      <>
                        <motionLine className="health-day-agenda-skeleton-icon" />
                        <motionLine className="health-day-agenda-skeleton-icon" />
                      </>
                    ) : (
                      <motionLine className="health-day-agenda-skeleton-icon" />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function hourRangeLabel(hour: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hour === 23) return '23:00–00:00';
  return `${pad(hour)}:00–${pad(hour + 1)}:00`;
}

function motionLine({ className }: { className: string }) {
  return <div className={`health-skeleton-line ${className}`} />;
}