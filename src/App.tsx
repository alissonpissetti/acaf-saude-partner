import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useCallback } from 'react';
import { getPartnerToken } from './api/auth';
import { usePortal } from './portalContext';
import { AppLayout } from './components/AppLayout';
import { SupportProvider } from './components/SupportProvider';
import { LoginPage } from './pages/LoginPage';
import { PartnerOnboardingPage } from './pages/PartnerOnboardingPage';
import { PartnerTeamInvitePage } from './pages/PartnerTeamInvitePage';
import { DashboardPage } from './pages/DashboardPage';
import { StudentsPage } from './pages/StudentsPage';
import { FinancialStatementPage } from './pages/FinancialStatementPage';
import { WithdrawalsPage } from './pages/WithdrawalsPage';
import { FinancialForecastPage } from './pages/FinancialForecastPage';
import { PixKeysPage } from './pages/PixKeysPage';
import { ReceptionPage } from './pages/ReceptionPage';
import { ModalitySchedulePage } from './pages/ModalitySchedulePage';
import { UnitsPage } from './pages/UnitsPage';
import { HealthMyProfilePage } from './pages/HealthMyProfilePage';
import { ClinicProfessionalsPage } from './pages/ClinicProfessionalsPage';
import { HealthClinicManagerRoute } from './components/HealthClinicManagerRoute';
import { HealthProfessionalRoute } from './components/HealthProfessionalRoute';
import { HealthNotStaffOnlyRoute } from './components/HealthNotStaffOnlyRoute';
import { UnitEditPage } from './pages/UnitEditPage';
import { NetworkEditPage } from './pages/NetworkEditPage';
import { HealthVitrineRedirectPage } from './pages/HealthVitrineRedirectPage';
import { IS_HEALTH_PORTAL } from './config';
import { AtendimentoRedirect } from './pages/AtendimentoRedirect';
import { unitEditPath } from './data/unitEditPaths';

function PartnerSupportShell({ children }: { children: React.ReactNode }) {
  const { state } = usePortal();
  const getExtraContext = useCallback(
    () => ({
      unitId: state.activeUnitId ?? null,
      contextMetadata: {
        networkId: state.networkId,
        networkName: state.networkName,
      },
    }),
    [state.activeUnitId, state.networkId, state.networkName],
  );

  return (
    <SupportProvider
      apiPrefix="/api/partner/support"
      getExtraContext={getExtraContext}
    >
      {children}
    </SupportProvider>
  );
}

function HealthUnitsListRoute() {
  if (IS_HEALTH_PORTAL) {
    return (
      <HealthClinicManagerRoute>
        <Navigate to="/cadastro/profissionais" replace />
      </HealthClinicManagerRoute>
    );
  }
  return <UnitsPage />;
}

function Protected({ children }: { children: React.ReactNode }) {
  const { state, loading } = usePortal();
  if (loading) {
    return (
      <div className="login-shell login-shell-loading">
        <p className="login-loading-text">Carregando portal…</p>
      </div>
    );
  }
  if (!getPartnerToken() || !state.loggedIn) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function LegacyRedirect({ to }: { to: string }) {
  return <Navigate to={to} replace />;
}

function OnboardingLegacyRedirect() {
  const { token } = useParams();
  return <Navigate to={token ? `/onboarding/${token}` : '/onboarding'} replace />;
}

function LegacyUnitCadastroRedirect() {
  const { unit } = usePortal();
  return <Navigate to={unitEditPath(unit.id)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/onboarding" element={<PartnerOnboardingPage />} />
      <Route path="/onboarding/:token" element={<PartnerOnboardingPage />} />
      <Route path="/login/onboarding" element={<OnboardingLegacyRedirect />} />
      <Route path="/login/onboarding/:token" element={<OnboardingLegacyRedirect />} />
      <Route path="/login/equipe/:token" element={<PartnerTeamInvitePage />} />
      <Route
        path="/"
        element={
          <Protected>
            <PartnerSupportShell>
              <AppLayout />
            </PartnerSupportShell>
          </Protected>
        }
      >
        <Route
          index
          element={
            <HealthNotStaffOnlyRoute>
              <DashboardPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route path="check-in" element={<ReceptionPage />} />
        <Route path="comercial/planos" element={<Navigate to="/comercial/agenda" replace />} />
        <Route path="comercial/diarias" element={<Navigate to="/comercial/agenda" replace />} />
        <Route path="comercial/agenda" element={<ModalitySchedulePage />} />
        <Route path="comercial/alunos" element={<StudentsPage />} />
        <Route
          path="cadastro/rede"
          element={
            <HealthClinicManagerRoute>
              <NetworkEditPage />
            </HealthClinicManagerRoute>
          }
        />
        <Route
          path="cadastro/perfil"
          element={
            <HealthProfessionalRoute>
              <HealthMyProfilePage />
            </HealthProfessionalRoute>
          }
        />
        <Route
          path="cadastro/profissionais"
          element={
            <HealthClinicManagerRoute>
              <ClinicProfessionalsPage />
            </HealthClinicManagerRoute>
          }
        />
        <Route path="cadastro/vitrine" element={<HealthVitrineRedirectPage />} />
        <Route path="unidades" element={<HealthUnitsListRoute />} />
        <Route
          path="unidades/:unitId"
          element={
            <HealthNotStaffOnlyRoute>
              <UnitEditPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route path="dados-cadastrais" element={<LegacyUnitCadastroRedirect />} />
        <Route
          path="financeiro/extrato"
          element={
            <HealthNotStaffOnlyRoute>
              <FinancialStatementPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route
          path="financeiro/previsao"
          element={
            <HealthNotStaffOnlyRoute>
              <FinancialForecastPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route
          path="financeiro/chaves-pix"
          element={
            <HealthNotStaffOnlyRoute>
              <PixKeysPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route
          path="financeiro/saques"
          element={
            <HealthNotStaffOnlyRoute>
              <WithdrawalsPage />
            </HealthNotStaffOnlyRoute>
          }
        />
        <Route path="atendimento" element={<AtendimentoRedirect />} />
        <Route path="estabelecimento" element={<LegacyRedirect to="/dados-cadastrais" />} />
        <Route path="planos" element={<LegacyRedirect to="/comercial/agenda" />} />
        <Route path="diarias" element={<LegacyRedirect to="/comercial/agenda" />} />
        <Route path="alunos" element={<LegacyRedirect to="/comercial/alunos" />} />
        <Route path="recepcao" element={<LegacyRedirect to="/check-in" />} />
        <Route path="repasses" element={<LegacyRedirect to="/financeiro/extrato" />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
