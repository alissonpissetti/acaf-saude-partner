import type { HealthPartnerSession } from '../api/health';

export function isHealthClinicManager(session: HealthPartnerSession | null | undefined): boolean {
  return Boolean(session?.roles.isClinicManager);
}

export function isHealthProfessional(session: HealthPartnerSession | null | undefined): boolean {
  return Boolean(session?.roles.isProfessional);
}

/** Gestor sem papel de profissional (convite só de clínica). */
export function isHealthManagerOnly(session: HealthPartnerSession | null | undefined): boolean {
  return isHealthClinicManager(session) && !isHealthProfessional(session);
}

/** Profissional sem gestão da clínica (convite de equipe / autônomo na rede). */
export function isHealthProfessionalOnly(session: HealthPartnerSession | null | undefined): boolean {
  return isHealthProfessional(session) && !isHealthClinicManager(session);
}

/** Listagens de gestão — não inclui `/unidades/:id` (vitrine do profissional). */
export function isHealthClinicManagerListPath(pathname: string): boolean {
  if (pathname === '/cadastro/rede' || pathname === '/cadastro/profissionais') return true;
  return pathname === '/unidades';
}

export function professionalMayEditUnit(
  session: HealthPartnerSession | null | undefined,
  unitId: string,
): boolean {
  if (!session) return true;
  if (session.roles.isClinicManager) return true;
  return session.unitIds.includes(unitId);
}