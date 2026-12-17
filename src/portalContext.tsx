import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  activeUnit,
  apiHealth,
  fetchBootstrap,
  fetchDomain,
  fetchPortal,
  fetchPartnerNetwork,
  patchActiveUnit,
  patchUnit,
  unitPatchWithoutPhotos,
  createUnit,
  type CreateUnitInput,
  type PartnerNetworkDetail,
  type PortalPayload,
} from './api/client';
import type { ConnectPlanId, GymStudent, GymUnit, PortalViewState, UnitPlanSpec, UnitScope } from './types';
import { gymNetFromGross, monthlyGymRepasseForStudentPlan } from './data/connectFees';
import { getHealthFeePercent, mergeUnitPlanSpecs, setConnectDomain } from './data/connectDomain';
import { patchUnitModalities } from './data/unitModalities';
import { channelLabel, tierLabel } from './data/helpers';
import { isAllUnitsScope } from './data/unitScope';
import {
  clearPartnerSession,
  getPartnerToken,
  getPartnerUser,
  partnerLogin,
  partnerLoginWithOtp,
  partnerMe,
  setPartnerSession,
  setPartnerUser,
  type PartnerLoginResult,
  type PartnerSessionUser,
} from './api/auth';
import {
  bootstrapFromLegacyPortal,
  buildPortalPayload,
  mergeBootstrapUnit,
  type PortalBootstrap,
} from './data/buildPortalView';
import { clearPartnerOnboardingWizardDone } from './data/partnerOnboardingWizard';
import { IS_HEALTH_PORTAL } from './config';
import { healthAtendimentoCopy } from './data/portalCopy';
import { fetchHealthSession, type HealthPartnerSession } from './api/health';
import { isHealthProfessionalOnly } from './data/healthPortalAudience';
import {
  fetchClinicProfessionalsCalendarStatus,
  type ClinicProfessionalCalendarStatus,
} from './api/healthCalendar';

type PortalContextValue = {
  state: PortalViewState;
  /** Dados do usuário logado (localStorage); alinhados ao /api/partner/auth/me após login. */
  sessionUser: PartnerSessionUser | null;
  unit: GymUnit;
  loading: boolean;
  error: string | null;
  loginWithPassword: (username: string, password: string) => Promise<void>;
  /** Usa accessToken retornado pela API (ex.: onboarding). */
  loginWithTokens: (result: PartnerLoginResult) => Promise<void>;
  loginWithOtp: (mobilePhone: string, code: string) => Promise<void>;
  loginWithPhoneToken: (phone: string, token: string) => Promise<void>;
  logout: () => void;
  refresh: () => Promise<void>;
  selectUnit: (unitId: string) => Promise<void>;
  setUnitScope: (scope: UnitScope) => void;
  isAllUnits: boolean;
  updateUnit: (patch: Partial<GymUnit>) => void;
  updatePlanSpec: (connectPlanId: ConnectPlanId, patch: Partial<UnitPlanSpec>) => void;
  toggleModality: (modality: string) => void;
  saveUnit: () => Promise<void>;
  createUnit: (input: CreateUnitInput) => Promise<GymUnit>;
  applyPortal: (portal: PortalPayload) => void;
  applyNetworkDetail: (detail: PartnerNetworkDetail) => void;
  healthSession: HealthPartnerSession | null;
  /** Gestor da clínica: profissionais da rede com status de agenda (null enquanto não carregado). */
  clinicProfessionals: ClinicProfessionalCalendarStatus[] | null;
  /** Nome do profissional por unitId (somente gestor); usado no seletor de unidade. */
  professionalNameByUnitId: Record<string, string>;
  reloadClinicProfessionals: () => Promise<void>;
  /** Atualiza o nome profissional na sessão saúde (ex.: após salvar Meu perfil) sem novo login. */
  setProfessionalDisplayName: (displayName: string) => void;
};

const PortalContext = createContext<PortalContextValue | null>(null);

const UNIT_SCOPE_KEY = 'connect_gym_unit_scope';

const PLACEHOLDER_UNIT: GymUnit = {
  id: '__health_placeholder__',
  unitName: 'Atendimento',
  neighborhood: '',
  city: '',
  openHours: '',
  description: '',
  modalities: [],
  dailyPassPrice: 0,
  dailyPassActive: false,
  dailyPassNotes: '',
  dailyPassModalities: [],
  planSpecs: [],
  heroPhotoDataUrl: null,
  galleryPhotoDataUrls: [],
};

function readUnitScope(): UnitScope {
  return localStorage.getItem(UNIT_SCOPE_KEY) === 'all' ? 'all' : 'single';
}

function portalToView(
  portal: PortalPayload,
  apiOnline: boolean,
  prev?: PortalViewState | null,
): PortalViewState {
  const defConnect = portal.defaultConnectFeePercent ?? prev?.defaultConnectFeePercent ?? 20;
  const defDaily =
    portal.defaultDailyFeePercent ?? prev?.defaultDailyFeePercent ?? defConnect;
  return {
    loggedIn: portal.loggedIn,
    apiOnline,
    networkId: portal.networkId,
    networkName: portal.networkName,
    networkLogoUrl: portal.networkLogoUrl ?? prev?.networkLogoUrl ?? null,
    networkSocial: portal.networkSocial ?? prev?.networkSocial ?? null,
    defaultConnectFeePercent: defConnect,
    defaultDailyFeePercent: defDaily,
    defaultHealthFeePercent:
      portal.defaultHealthFeePercent ??
      prev?.defaultHealthFeePercent ??
      (IS_HEALTH_PORTAL ? getHealthFeePercent() : defDaily),
    networkConnectFeePercentOverride:
      portal.networkConnectFeePercentOverride ?? prev?.networkConnectFeePercentOverride ?? null,
    networkDailyFeePercentOverride:
      portal.networkDailyFeePercentOverride ?? prev?.networkDailyFeePercentOverride ?? null,
    activeUnitId: portal.activeUnitId,
    unitScope: portal.unitScope ?? readUnitScope(),
    units: portal.units,
    students: portal.students,
    payout: portal.payout,
    payoutsByUnit: portal.payoutsByUnit ?? {},
    payoutHistoryByUnit: portal.payoutHistoryByUnit ?? {},
    checkInLog: portal.checkInLog,
  };
}

function emptyPortalState(apiOnline: boolean): PortalViewState {
  return {
    loggedIn: false,
    apiOnline,
    networkId: '',
    networkName: '',
    networkLogoUrl: null,
    networkSocial: null,
    defaultConnectFeePercent: 20,
    defaultDailyFeePercent: 20,
    defaultHealthFeePercent: 20,
    networkConnectFeePercentOverride: null,
    networkDailyFeePercentOverride: null,
    activeUnitId: '',
    unitScope: 'single',
    units: [],
    students: [],
    payout: {
      monthLabel: '',
      dailyPassGross: 0,
      dailyPassNet: 0,
      connectRepasseTotal: 0,
      totalNet: 0,
      status: 'open',
      connectLines: [],
      recentDailySales: [],
    },
    checkInLog: [],
    payoutsByUnit: {},
    payoutHistoryByUnit: {},
  };
}

async function loadBootstrapData(): Promise<PortalBootstrap> {
  try {
    return await fetchBootstrap();
  } catch {
    const single = await fetchPortal('single');
    let all = single;
    try {
      all = await fetchPortal('all');
    } catch {
      /* API legada pode não aceitar scope=all */
    }
    const payoutsByUnit =
      all.payoutsByUnit ?? single.payoutsByUnit ?? { [single.activeUnitId]: single.payout };
    const defConnect =
      all.defaultConnectFeePercent ?? single.defaultConnectFeePercent ?? 20;
    const defDaily =
      all.defaultDailyFeePercent ??
      single.defaultDailyFeePercent ??
      all.defaultConnectFeePercent ??
      single.defaultConnectFeePercent ??
      defConnect;
    const defHealth =
      all.defaultHealthFeePercent ??
      single.defaultHealthFeePercent ??
      (IS_HEALTH_PORTAL ? getHealthFeePercent() : defDaily);
    return {
      networkId: all.networkId,
      networkName: all.networkName,
      defaultConnectFeePercent: defConnect,
      defaultDailyFeePercent: defDaily,
      defaultHealthFeePercent: defHealth,
      networkConnectFeePercentOverride:
        all.networkConnectFeePercentOverride ?? single.networkConnectFeePercentOverride ?? null,
      networkDailyFeePercentOverride:
        all.networkDailyFeePercentOverride ?? single.networkDailyFeePercentOverride ?? null,
      activeUnitId: single.activeUnitId,
      units: all.units.length ? all.units : single.units,
      students: all.students.length >= single.students.length ? all.students : single.students,
      payoutsByUnit,
      payoutHistoryByUnit:
        all.payoutHistoryByUnit ??
        single.payoutHistoryByUnit ??
        Object.fromEntries(Object.entries(payoutsByUnit).map(([id, p]) => [id, [p]])),
      checkInLog: all.checkInLog.length >= single.checkInLog.length ? all.checkInLog : single.checkInLog,
    };
  }
}

export function PortalProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PortalViewState | null>(null);
  const [draftUnit, setDraftUnit] = useState<GymUnit | null>(null);
  const [healthSession, setHealthSession] = useState<HealthPartnerSession | null>(null);
  const [storedUser, setStoredUser] = useState<PartnerSessionUser | null>(() => getPartnerUser());
  const [clinicProfessionals, setClinicProfessionals] = useState<
    ClinicProfessionalCalendarStatus[] | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const bootstrapRef = useRef<PortalBootstrap | null>(null);

  const applyPortal = useCallback((portal: PortalPayload) => {
    setState((prev) => portalToView(portal, prev?.apiOnline ?? true, prev));
    const current = activeUnit(portal);
    setDraftUnit({
      ...current,
      planSpecs: mergeUnitPlanSpecs(current.planSpecs),
    });
  }, []);

  const applyNetworkDetail = useCallback((detail: PartnerNetworkDetail) => {
    setState((prev) =>
      prev
        ? {
            ...prev,
            networkId: detail.id,
            networkName: detail.name,
            networkLogoUrl: detail.logoUrl,
            networkSocial: detail.social,
            ...(detail.defaultConnectFeePercent != null
              ? { defaultConnectFeePercent: detail.defaultConnectFeePercent }
              : {}),
            ...(detail.defaultDailyFeePercent != null
              ? { defaultDailyFeePercent: detail.defaultDailyFeePercent }
              : {}),
            ...(detail.defaultHealthFeePercent != null
              ? { defaultHealthFeePercent: detail.defaultHealthFeePercent }
              : {}),
            ...(detail.connectFeePercentOverride !== undefined
              ? { networkConnectFeePercentOverride: detail.connectFeePercentOverride }
              : {}),
            ...(detail.dailyFeePercentOverride !== undefined
              ? { networkDailyFeePercentOverride: detail.dailyFeePercentOverride }
              : {}),
          }
        : prev,
    );
  }, []);

  const applyScopeFromBootstrap = useCallback(
    (scope: UnitScope) => {
      const boot = bootstrapRef.current;
      if (!boot) return;
      applyPortal(buildPortalPayload(boot, scope));
    },
    [applyPortal],
  );

  const loadClinicProfessionals = useCallback(
    async (health: HealthPartnerSession | null) => {
      if (!IS_HEALTH_PORTAL || !(health?.roles.isClinicManager || health?.roles.isClinicStaff)) {
        setClinicProfessionals(null);
        return;
      }
      const networkIds = [
        ...new Set([
          ...(health.clinicManagerNetworkIds ?? []),
          ...(health.clinicStaffNetworkIds ?? []),
        ]),
      ];
      try {
        const lists = await Promise.all(
          networkIds.map((id) => fetchClinicProfessionalsCalendarStatus(id)),
        );
        setClinicProfessionals(lists.flat());
      } catch {
        /* não bloqueia o portal; seletor volta a usar o nome da unidade */
        setClinicProfessionals(null);
      }
    },
    [],
  );

  const reloadClinicProfessionals = useCallback(
    () => loadClinicProfessionals(healthSession),
    [loadClinicProfessionals, healthSession],
  );

  const refresh = useCallback(async () => {
    const hadToken = Boolean(getPartnerToken());

    try {
      const online = await apiHealth();
      if (!online) {
        const message =
          'API indisponível. Inicie connect-api com npm run start:dev na pasta connect-api.';
        setError(message);
        const scope = readUnitScope();
        const boot = bootstrapRef.current;
        setState((prev) => {
          if (boot && prev) {
            const payload = buildPortalPayload(boot, scope);
            return {
              ...portalToView(
                {
                  ...payload,
                  networkLogoUrl: prev.networkLogoUrl ?? payload.networkLogoUrl,
                  networkSocial: prev.networkSocial ?? payload.networkSocial,
                },
                false,
                prev,
              ),
              loggedIn: prev.loggedIn,
            };
          }
          if (prev) {
            return { ...prev, apiOnline: false, unitScope: scope };
          }
          return emptyPortalState(false);
        });
        if (hadToken) throw new Error(message);
        return;
      }
      setError(null);

      try {
        const domain = await fetchDomain();
        setConnectDomain(domain);
      } catch {
        /* mantém fallback local */
      }

      if (!getPartnerToken()) {
        setState(emptyPortalState(true));
        return;
      }

      try {
        const me = await partnerMe();
        if (me?.user) {
          // Evita nome/e-mail obsoletos no localStorage (login antigo) após renomear/atualizar cadastro.
          setPartnerUser(me.user);
          setStoredUser(getPartnerUser());
        }
      } catch (e) {
        clearPartnerSession();
        setState(emptyPortalState(true));
        throw new Error(
          e instanceof Error ? e.message : 'Sessão inválida. Faça login novamente.',
        );
      }

      let health: HealthPartnerSession | null = null;
      try {
        health = await fetchHealthSession();
        setHealthSession(health);
      } catch {
        setHealthSession(null);
      }
      void loadClinicProfessionals(health);

      const boot = await loadBootstrapData();
      if (!boot.units.length) {
        if (
          IS_HEALTH_PORTAL &&
          health &&
          (health.roles.isClinicManager ||
            health.roles.isClinicStaff ||
            health.roles.isProfessional)
        ) {
          const clinic = health.managedClinics[0];
          const networkId = clinic?.networkId ?? health.professional?.id ?? '';
          const networkName =
            clinic?.networkName ??
            health.professional?.displayName ??
            (health.roles.isClinicManager || health.roles.isClinicStaff ? 'Clínica' : 'Profissional');
          const synthetic: PortalBootstrap = {
            networkId,
            networkName,
            defaultConnectFeePercent: boot.defaultConnectFeePercent ?? 20,
            defaultDailyFeePercent: boot.defaultDailyFeePercent ?? 20,
            defaultHealthFeePercent:
              boot.defaultHealthFeePercent ?? getHealthFeePercent(),
            networkConnectFeePercentOverride: boot.networkConnectFeePercentOverride ?? null,
            networkDailyFeePercentOverride: boot.networkDailyFeePercentOverride ?? null,
            activeUnitId: '',
            units: [],
            students: [],
            payoutsByUnit: {},
            payoutHistoryByUnit: {},
            checkInLog: [],
          };
          bootstrapRef.current = synthetic;
          applyPortal(buildPortalPayload(synthetic, 'single'));
          try {
            const net = await fetchPartnerNetwork();
            applyNetworkDetail(net);
          } catch {
            /* gestor sem unidades ainda */
          }
          return;
        }
        clearPartnerSession();
        const message = IS_HEALTH_PORTAL
          ? healthAtendimentoCopy.noneLinked
          : 'Nenhuma unidade vinculada ao seu usuário. Peça acesso no painel admin (aba Acesso parceiro).';
        setError(message);
        setState(emptyPortalState(true));
        throw new Error(message);
      }
      bootstrapRef.current = boot;
      let scope = readUnitScope();
      if (IS_HEALTH_PORTAL && health && isHealthProfessionalOnly(health)) {
        scope = 'single';
        localStorage.setItem(UNIT_SCOPE_KEY, 'single');
      }
      if (boot.units.length === 1) {
        scope = 'single';
        localStorage.setItem(UNIT_SCOPE_KEY, 'single');
        boot.activeUnitId = boot.units[0]!.id;
      }
      applyPortal(buildPortalPayload(boot, scope));

      try {
        const net = await fetchPartnerNetwork();
        applyNetworkDetail(net);
      } catch {
        /* API sem rota de rede ou conta com várias redes */
      }
    } catch (e) {
      if (e instanceof Error) {
        if (!getPartnerToken() && hadToken) {
          setError(e.message);
        }
        throw e;
      }
      clearPartnerSession();
      const message = 'Não foi possível carregar os dados do portal. Verifique seu acesso e se a API está no ar.';
      setError(message);
      setState(emptyPortalState(true));
      throw new Error(message);
    }
  }, [applyPortal, loadClinicProfessionals]);

  useEffect(() => {
    void (async () => {
      setLoading(true);
      try {
        await refresh();
      } catch {
        /* erro exibido no login ou no contexto */
      } finally {
        setLoading(false);
      }
    })();
  }, [refresh]);

  const completeLogin = useCallback(async () => {
    await refresh();
  }, [refresh]);

  const loginWithPassword = useCallback(
    async (username: string, password: string) => {
      const login = username.trim();
      if (!login || !password) {
        throw new Error('Informe e-mail ou CPF e senha.');
      }
      const result = await partnerLogin(login, password);
      setPartnerSession(result.accessToken, {
        ...result.user,
        source: result.user.source ?? 'platform',
      });
      await completeLogin();
    },
    [completeLogin],
  );

  const loginWithTokens = useCallback(
    async (result: PartnerLoginResult) => {
      setPartnerSession(result.accessToken, {
        ...result.user,
        source: result.user.source ?? 'platform',
      });
      await completeLogin();
    },
    [completeLogin],
  );

  const loginWithOtp = useCallback(
    async (mobilePhone: string, code: string) => {
      const result = await partnerLoginWithOtp(mobilePhone, code.trim());
      setPartnerSession(result.accessToken, {
        ...result.user,
        source: result.user.source ?? 'platform',
      });
      await completeLogin();
    },
    [completeLogin],
  );

  const loginWithPhoneToken = useCallback(async (_phone: string, _token: string) => {
    throw new Error('Login por telefone ainda não está disponível. Use e-mail ou CPF.');
  }, []);

  const logout = useCallback(() => {
    clearPartnerSession();
    clearPartnerOnboardingWizardDone();
    setStoredUser(null);
    setHealthSession(null);
    bootstrapRef.current = null;
    setClinicProfessionals(null);
    setState(emptyPortalState(true));
    setError(null);
  }, []);

  const selectUnit = useCallback(
    async (unitId: string) => {
      await patchActiveUnit(unitId);
      const boot = bootstrapRef.current;
      if (boot) {
        bootstrapRef.current = { ...boot, activeUnitId: unitId };
        applyScopeFromBootstrap(readUnitScope());
        return;
      }
      await refresh();
    },
    [applyScopeFromBootstrap, refresh],
  );

  const setUnitScope = useCallback(
    (scope: UnitScope) => {
      if (bootstrapRef.current?.units.length === 1) {
        scope = 'single';
      }
      localStorage.setItem(UNIT_SCOPE_KEY, scope);
      const boot = bootstrapRef.current;
      if (boot) {
        applyPortal(buildPortalPayload(boot, scope));
        return;
      }
      setState((prev) => (prev ? { ...prev, unitScope: scope } : prev));
      void refresh();
    },
    [applyPortal, refresh],
  );

  const updateUnit = useCallback((patch: Partial<GymUnit>) => {
    setDraftUnit((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const updatePlanSpec = useCallback(
    (connectPlanId: ConnectPlanId, patch: Partial<UnitPlanSpec>) => {
      setDraftUnit((prev) => {
        if (!prev) return prev;
        const planSpecs = mergeUnitPlanSpecs(prev.planSpecs).map((s) =>
          s.connectPlanId === connectPlanId ? { ...s, ...patch } : s,
        );
        return { ...prev, planSpecs };
      });
    },
    [],
  );

  const toggleModality = useCallback((modality: string) => {
    setDraftUnit((prev) => {
      if (!prev) return prev;
      const mods = prev.modalities;
      const next = mods.includes(modality) ? mods.filter((m) => m !== modality) : [...mods, modality];
      return { ...prev, ...patchUnitModalities(prev, next) };
    });
  }, []);

  const saveUnit = useCallback(async () => {
    if (!draftUnit || !state) return;
    const scope = state.unitScope;
    const portal = await patchUnit(draftUnit.id, unitPatchWithoutPhotos(draftUnit), scope);
    if (bootstrapRef.current) {
      bootstrapRef.current = mergeBootstrapUnit(bootstrapRef.current, draftUnit);
    }
    applyPortal(
      portal.unitScope
        ? portal
        : buildPortalPayload(bootstrapRef.current ?? bootstrapFromLegacyPortal(portal), scope),
    );
    await refresh();
  }, [draftUnit, state, applyPortal, refresh]);

  const createUnitHandler = useCallback(
    async (input: CreateUnitInput) => {
      const scope = state?.unitScope ?? readUnitScope();
      const portal = await createUnit(input, scope);
      const created =
        portal.units.find((u) => u.id === portal.activeUnitId) ??
        portal.units[portal.units.length - 1]!;
      if (bootstrapRef.current) {
        bootstrapRef.current = {
          ...bootstrapRef.current,
          activeUnitId: portal.activeUnitId,
          units: portal.units,
          payoutsByUnit: portal.payoutsByUnit,
          payoutHistoryByUnit: portal.payoutHistoryByUnit ?? bootstrapRef.current.payoutHistoryByUnit,
        };
      }
      applyPortal(portal.unitScope ? portal : buildPortalPayload(bootstrapRef.current!, scope));
      return created;
    },
    [applyPortal, state?.unitScope],
  );

  const unit =
    draftUnit ??
    state?.units.find((u) => u.id === state.activeUnitId) ??
    state?.units[0] ??
    PLACEHOLDER_UNIT;
  const isAllUnits = state?.unitScope === 'all' && (state?.units.length ?? 0) > 1;

  const setProfessionalDisplayName = useCallback((displayName: string) => {
    const name = displayName.trim();
    if (!name) return;
    setHealthSession((prev) =>
      prev?.professional
        ? { ...prev, professional: { ...prev.professional, displayName: name } }
        : prev,
    );
  }, []);

  /** Na saúde, o chip da sidebar usa o nome do registro profissional (não o nome do usuário). */
  const sessionUser = useMemo((): PartnerSessionUser | null => {
    const user = storedUser ?? getPartnerUser();
    const proName = healthSession?.professional?.displayName?.trim();
    if (!user || !IS_HEALTH_PORTAL || !proName) return user;
    return { ...user, name: proName };
  }, [healthSession, storedUser]);

  const professionalNameByUnitId = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of clinicProfessionals ?? []) {
      if (row.unitId && row.displayName.trim() && !map[row.unitId]) {
        map[row.unitId] = row.displayName.trim();
      }
    }
    return map;
  }, [clinicProfessionals]);

  const value = useMemo(
    (): PortalContextValue | null =>
      state
        ? {
            state: {
              ...state,
              loggedIn: Boolean(getPartnerToken()) && state.loggedIn,
            },
            sessionUser,
            unit,
            loading,
            error,
            loginWithPassword,
            loginWithTokens,
            loginWithOtp,
            loginWithPhoneToken,
            logout,
            refresh,
            selectUnit,
            setUnitScope,
            isAllUnits,
            updateUnit,
            updatePlanSpec,
            toggleModality,
            saveUnit,
            createUnit: createUnitHandler,
            applyPortal,
            applyNetworkDetail,
            healthSession,
            clinicProfessionals,
            professionalNameByUnitId,
            reloadClinicProfessionals,
            setProfessionalDisplayName,
          }
        : null,
    [
      state,
      sessionUser,
      setProfessionalDisplayName,
      unit,
      loading,
      error,
      healthSession,
      clinicProfessionals,
      professionalNameByUnitId,
      reloadClinicProfessionals,
      loginWithPassword,
      loginWithTokens,
      loginWithOtp,
      loginWithPhoneToken,
      logout,
      refresh,
      selectUnit,
      setUnitScope,
      isAllUnits,
      updateUnit,
      updatePlanSpec,
      toggleModality,
      saveUnit,
      createUnitHandler,
      applyPortal,
      applyNetworkDetail,
    ],
  );

  if (!value) {
    return (
      <div style={{ padding: 24 }}>
        {loading ? 'Carregando portal…' : 'Não foi possível iniciar o portal.'}
      </div>
    );
  }

  return <PortalContext.Provider value={value}>{children}</PortalContext.Provider>;
}

export function usePortal() {
  const ctx = useContext(PortalContext);
  if (!ctx) throw new Error('usePortal must be used within PortalProvider');
  return ctx;
}

export function dailyNet(gross: number): number {
  return gymNetFromGross(gross);
}

export { channelLabel, tierLabel, monthlyGymRepasseForStudentPlan };

export function mergePlanSpecs(saved: UnitPlanSpec[] | undefined): UnitPlanSpec[] {
  return mergeUnitPlanSpecs(saved);
}

export function filterStudents(
  students: GymStudent[],
  query: string,
  channel: 'all' | GymStudent['channel'],
): GymStudent[] {
  const q = query.trim().toLowerCase();
  return students.filter((s) => {
    if (channel !== 'all' && s.channel !== channel) return false;
    if (!q) return true;
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });
}

export function useDashboardStats() {
  const { state, unit } = usePortal();
  const { students, payout } = state;

  const primaryMembers = students.filter((s) => s.channel === 'connect_primary');
  const dailyBuyers = students.filter((s) => s.channel === 'daily_pass');
  const checkInsMonth = students.reduce((a, s) => a + s.checkInsThisMonth, 0);

  return {
    unit,
    networkName: state.networkName,
    primaryMembers: primaryMembers.length,
    dailyBuyers: dailyBuyers.length,
    checkInsMonth,
    receptionToday: state.checkInLog.filter((c) => {
      const d = new Date(c.validatedAt);
      const now = new Date();
      return d.toDateString() === now.toDateString();
    }).length,
    payoutPreview: payout.totalNet,
    unitScope: state.unitScope,
    unitCount: state.units.length,
    dailyPassPrice: isAllUnitsScope(state.unitScope) ? null : unit.dailyPassPrice,
    enabledTiers: isAllUnitsScope(state.unitScope)
      ? null
      : unit.planSpecs.filter((p) => p.enabled).length,
    apiOnline: state.apiOnline,
  };
}
