import type { PartnerOnboardingWizardStep } from '../data/partnerOnboardingWizard';
import { ONBOARDING_WIZARD_STEPS } from '../data/partnerOnboardingWizard';
import type { HealthOnboardingStepDef } from '../data/healthOnboarding';
import './PartnerOnboardingStepper.css';

type Props = {
  current: PartnerOnboardingWizardStep;
  steps?: HealthOnboardingStepDef[];
  maxReachable?: PartnerOnboardingWizardStep;
  allowStepNavigation?: boolean;
  onStepSelect?: (step: PartnerOnboardingWizardStep) => void;
};

export function PartnerOnboardingStepper({
  current,
  steps,
  maxReachable = 4,
  allowStepNavigation = false,
  onStepSelect,
}: Props) {
  const list = steps?.length ? steps : ONBOARDING_WIZARD_STEPS;
  return (
    <nav className="onb-stepper" aria-label="Progresso do cadastro">
      <ol
        className="onb-stepper-list"
        style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}
      >
        {list.map(({ step, label }) => {
          const done = step < current;
          const active = step === current;
          const reachable = step >= 2 && step <= maxReachable;
          const navigable =
            allowStepNavigation && onStepSelect && reachable && step !== current;
          return (
            <li
              key={step}
              className={
                active
                  ? 'onb-stepper-item onb-stepper-item-active'
                  : done
                    ? 'onb-stepper-item onb-stepper-item-done'
                    : 'onb-stepper-item'
              }
              aria-current={active ? 'step' : undefined}
            >
              {navigable ? (
                <button
                  type="button"
                  className="onb-stepper-hit"
                  onClick={() => onStepSelect(step)}
                  title={`Ir para: ${label}`}
                >
                  <span className="onb-stepper-marker" aria-hidden>
                    {done ? '✓' : step}
                  </span>
                  <span className="onb-stepper-label">{label}</span>
                </button>
              ) : (
                <>
                  <span className="onb-stepper-marker" aria-hidden>
                    {done ? '✓' : step}
                  </span>
                  <span className="onb-stepper-label">{label}</span>
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}