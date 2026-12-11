import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { isHealthProfessional } from '../data/healthPortalAudience';
import { usePortal } from '../portalContext';

export function HealthProfessionalRoute({ children }: { children: ReactNode }) {
  const { healthSession } = usePortal();
  if (!isHealthProfessional(healthSession)) {
    return <Navigate to="/" replace />;
  }
  return children;
}