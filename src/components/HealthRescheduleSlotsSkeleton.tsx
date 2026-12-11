/** Esqueleto dos dias/horários no modal de reagendamento. */
export function HealthRescheduleSlotsSkeleton() {
  return (
    <div className="health-reschedule-days health-reschedule-skeleton" aria-busy="true">
      {[0, 1, 2].map((day) => (
        <section key={day} className="health-reschedule-day">
          <ModuleTitleSkeleton />
          <div className="health-appointment-slot-grid">
            {[0, 1, 2, 3].map((chip) => (
              <Line key={chip} className="health-reschedule-skeleton-chip" />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ModuleTitleSkeleton() {
  return <div className="health-skeleton-line health-reschedule-skeleton-day-title" />;
}

function Line({ className }: { className: string }) {
  return <div className={`health-skeleton-line ${className}`} />;
}