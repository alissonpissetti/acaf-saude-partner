type Props = {
  label?: string;
  className?: string;
};

/** Spinner compacto para banners e overlays da agenda. */
export function HealthAgendaInlineSpinner({ label, className }: Props) {
  return (
    <span className={className ? `health-inline-spinner-wrap ${className}` : 'health-inline-spinner-wrap'}>
      <span className="health-inline-spinner" aria-hidden />
      {label ? <span className="health-inline-spinner-label">{label}</span> : null}
    </span>
  );
}