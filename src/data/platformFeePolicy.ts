import { IS_HEALTH_PORTAL } from '../config';
import type { GymUnit } from '../types';
import { getHealthFeePercent } from './connectDomain';

/** Valores efetivos vindos do portal (padrão global + overrides da rede). */
export type PortalFeePolicy = {
  defaultConnectFeePercent: number;
  defaultDailyFeePercent: number;
  /** Padrão global Saúde (`healthFeePercent` em Configurações). */
  defaultHealthFeePercent: number;
  networkConnectFeePercentOverride: number | null;
  networkDailyFeePercentOverride: number | null;
};

/** Padrão global Saúde: API/bootstrap ou domínio (`/api/domain` · healthFeePercent). */
export function resolveGlobalHealthFeePercent(view: {
  defaultHealthFeePercent?: number;
  defaultDailyFeePercent: number;
}): number {
  const fromDomain = getHealthFeePercent();
  const fromView = view.defaultHealthFeePercent;
  if (fromView == null || !Number.isFinite(fromView)) {
    return clampFeePercent(fromDomain);
  }
  // Bootstrap legado copiava dailyFee (wellness, ex. 20%) quando a API não enviava defaultHealthFeePercent.
  if (
    IS_HEALTH_PORTAL &&
    fromView === view.defaultDailyFeePercent &&
    fromDomain !== fromView
  ) {
    return clampFeePercent(fromDomain);
  }
  return clampFeePercent(fromView);
}

export function portalFeePolicyFromView(view: import('../types').PortalViewState): PortalFeePolicy {
  const defaultHealthFeePercent = resolveGlobalHealthFeePercent(view);
  return {
    defaultConnectFeePercent: IS_HEALTH_PORTAL
      ? defaultHealthFeePercent
      : view.defaultConnectFeePercent,
    defaultDailyFeePercent: IS_HEALTH_PORTAL
      ? defaultHealthFeePercent
      : view.defaultDailyFeePercent,
    defaultHealthFeePercent,
    networkConnectFeePercentOverride: view.networkConnectFeePercentOverride,
    networkDailyFeePercentOverride: view.networkDailyFeePercentOverride,
  };
}

function clampFeePercent(n: number): number {
  if (!Number.isFinite(n)) return 20;
  return Math.min(100, Math.max(0, n));
}

/**
 * Hierarquia: override da unidade → override da rede → % padrão global (Configurações).
 */
export function resolveConnectFeePercentForUnit(
  unit: GymUnit | undefined,
  policy: PortalFeePolicy,
): number {
  if (
    unit?.connectFeePercentOverride != null &&
    Number.isFinite(unit.connectFeePercentOverride)
  ) {
    return clampFeePercent(unit.connectFeePercentOverride);
  }
  if (
    policy.networkConnectFeePercentOverride != null &&
    Number.isFinite(policy.networkConnectFeePercentOverride)
  ) {
    return clampFeePercent(policy.networkConnectFeePercentOverride);
  }
  if (IS_HEALTH_PORTAL) {
    return clampFeePercent(policy.defaultHealthFeePercent);
  }
  return clampFeePercent(policy.defaultConnectFeePercent);
}

export function resolveDailyFeePercentForUnit(
  unit: GymUnit | undefined,
  policy: PortalFeePolicy,
): number {
  if (
    unit?.dailyFeePercentOverride != null &&
    Number.isFinite(unit.dailyFeePercentOverride)
  ) {
    return clampFeePercent(unit.dailyFeePercentOverride);
  }
  if (
    policy.networkDailyFeePercentOverride != null &&
    Number.isFinite(policy.networkDailyFeePercentOverride)
  ) {
    return clampFeePercent(policy.networkDailyFeePercentOverride);
  }
  if (IS_HEALTH_PORTAL) {
    return clampFeePercent(policy.defaultHealthFeePercent);
  }
  return clampFeePercent(policy.defaultDailyFeePercent);
}

export function blendedFeeRateFromParts(
  dailyGross: number,
  connectGross: number,
  dailyFeePercent: number,
  connectFeePercent: number,
): number {
  const total = dailyGross + connectGross;
  if (total <= 0) return connectFeePercent;
  return (
    (dailyGross * dailyFeePercent + connectGross * connectFeePercent) / total
  );
}
