import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { isHealthClinicManager } from '../data/healthPortalAudience';
import { usePortal } from '../portalContext';

/** Rotas de gestão da clínica (rede, equipe, lista legada de unidades). */
export function HealthClinicManagerRoute({ children }: { children: ReactNode }) {
  const { healthSession } = usePortal();
  if (!isHealthClinicManager(healthSession)) {
    return <Navigate to="/" replace />;
  }
  return children;
}