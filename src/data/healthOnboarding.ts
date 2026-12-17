import type { PartnerOnboardingPreview } from '../api/auth';
import type { PartnerOnboardingWizardStep } from './partnerOnboardingWizard';

export type HealthInviteTarget =
  | 'clinic_manager'
  | 'clinic_secretary'
  | 'clinic_professional'
  | 'solo_professional';

export type HealthOnboardingStepDef = { step: PartnerOnboardingWizardStep; label: string };

export function resolveHealthInviteTarget(
  preview: PartnerOnboardingPreview | null,
): HealthInviteTarget | null {
  if (!preview) return null;
  if (preview.healthInviteTarget) return preview.healthInviteTarget;
  if (preview.inviteKind === 'health_professional_solo') return 'solo_professional';
  if (preview.inviteKind === 'health_clinic_manager') return 'clinic_manager';
  if (preview.inviteKind === 'health_clinic_secretary') return 'clinic_secretary';
  if (preview.inviteKind === 'health_clinic_professional') return 'clinic_professional';
  return null;
}

export function healthOnboardingSteps(target: HealthInviteTarget | null): HealthOnboardingStepDef[] {
  if (target === 'clinic_manager') {
    return [
      { step: 1, label: 'Seu acesso' },
      { step: 2, label: 'Termos' },
      { step: 3, label: 'Dados da clínica' },
      { step: 4, label: 'Equipe' },
    ];
  }
  if (target === 'clinic_secretary') {
    return [
      { step: 1, label: 'Seu acesso' },
      { step: 2, label: 'Pronto' },
    ];
  }
  if (target === 'clinic_professional' || target === 'solo_professional') {
    return [
      { step: 1, label: 'Seu acesso' },
      { step: 2, label: 'Termos' },
      { step: 3, label: 'Seu perfil' },
    ];
  }
  return [
    { step: 1, label: 'Seu acesso' },
    { step: 2, label: 'Termos' },
    { step: 3, label: 'Dados da rede' },
    { step: 4, label: 'Profissionais na rede' },
  ];
}

export function healthOnboardingMaxStep(target: HealthInviteTarget | null): PartnerOnboardingWizardStep {
  if (target === 'clinic_manager') return 4;
  if (target === 'clinic_secretary') return 2;
  if (target === 'clinic_professional' || target === 'solo_professional') return 3;
  return 4;
}

export type HealthOnboardingStep1Lead =
  | { kind: 'solo' }
  | { kind: 'clinic_professional'; clinicName: string; professionalName?: string | null }
  | { kind: 'clinic_manager'; clinicName: string }
  | { kind: 'clinic_secretary'; clinicName: string }
  | { kind: 'default'; networkName: string };

export function healthOnboardingStep1Lead(
  target: HealthInviteTarget | null,
  preview: PartnerOnboardingPreview,
): HealthOnboardingStep1Lead {
  if (target === 'solo_professional') return { kind: 'solo' };
  if (target === 'clinic_professional') {
    return {
      kind: 'clinic_professional',
      clinicName: preview.networkName,
      professionalName: preview.professionalDisplayName,
    };
  }
  if (target === 'clinic_manager') {
    return { kind: 'clinic_manager', clinicName: preview.networkName };
  }
  if (target === 'clinic_secretary') {
    return { kind: 'clinic_secretary', clinicName: preview.networkName };
  }
  return { kind: 'default', networkName: preview.networkName };
}