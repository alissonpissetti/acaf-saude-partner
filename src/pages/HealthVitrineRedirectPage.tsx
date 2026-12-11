import { Navigate } from 'react-router-dom';
import { unitEditPath } from '../data/unitEditPaths';
import { usePortal } from '../portalContext';

/** Profissional: abre a edição da vitrine (unidade vinculada) no app. */
export function HealthVitrineRedirectPage() {
  const { state, healthSession } = usePortal();
  const unitId =
    state.activeUnitId ||
    healthSession?.activeLinks.find((l) => l.status === 'active')?.unitId ||
    healthSession?.activeLinks[0]?.unitId ||
    state.units[0]?.id;

  if (!unitId) {
    return <Navigate to="/cadastro/perfil" replace />;
  }
  return <Navigate to={unitEditPath(unitId)} replace />;
}