import type { HealthInviteTarget } from './healthOnboarding';

/** Variante de minuta no onboarding Movly Saúde. */
export type HealthLegalTermsVariant = 'professional' | 'clinic';

export function resolveHealthLegalTermsVariant(
  target: HealthInviteTarget | null,
): HealthLegalTermsVariant {
  return target === 'clinic_manager' ? 'clinic' : 'professional';
}

const HEALTH_TERMS_API_SEGMENT: Record<HealthLegalTermsVariant, string> = {
  professional: 'health-professional',
  clinic: 'health-clinic',
};

export function healthLegalTermsApiSegment(variant: HealthLegalTermsVariant): string {
  return HEALTH_TERMS_API_SEGMENT[variant];
}

export const HEALTH_LEGAL_TERMS_COPY: Record<
  HealthLegalTermsVariant,
  { pageTitle: string; lead: string; checkbox: string }
> = {
  professional: {
    pageTitle: 'Minuta de parceria — profissional',
    lead:
      'Leia o contrato personalizado para o seu cadastro como profissional de saúde na Movly. A assinatura é obrigatória para continuar.',
    checkbox: 'Li integralmente a minuta e concordo com seus termos como profissional de saúde',
  },
  clinic: {
    pageTitle: 'Minuta de parceria — clínica',
    lead:
      'Leia o contrato personalizado da clínica na Movly. A assinatura é obrigatória para continuar o cadastro da rede.',
    checkbox: 'Li integralmente a minuta e concordo com seus termos em nome da clínica',
  },
};