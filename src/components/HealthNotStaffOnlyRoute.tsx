import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { HEALTH_STAFF_HOME_PATH, isHealthClinicStaffOnly } from '../data/healthPortalAudience';
import { usePortal } from '../portalContext';

/** Bloqueia áreas financeiras/cadastrais para secretária (equipe administrativa) — vai para a agenda. */
export function HealthNotStaffOnlyRoute({ children }: { children: ReactNode }) {
  const { healthSession } = usePortal();
  if (isHealthClinicStaffOnly(healthSession)) {
    return <Navigate to={HEALTH_STAFF_HOME_PATH} replace />;
  }
  return children;
}
