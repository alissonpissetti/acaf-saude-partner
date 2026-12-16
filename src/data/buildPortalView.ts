import type { PortalPayload } from '../api/client';
import { IS_HEALTH_PORTAL } from '../config';
import type { CheckInLogEntry, GymStudent, MonthlyPayout, UnitScope } from '../types';
import { aggregatePayouts } from './aggregatePayout';
import { getHealthFeePercent } from './connectDomain';
import { dedupeCheckInsByPersonPerDay, sortCheckInsDescending } from './receptionReport';

/** Limite de check-ins enviados ao portal (evita payload excessivo). */
const PORTAL_LOG_LIMIT_ALL = 2500;
const PORTAL_LOG_LIMIT_UNIT = 1500;

function checkInsForPortal(log: CheckInLogEntry[], unitId?: string, limit = PORTAL_LOG_LIMIT_ALL): CheckInLogEntry[] {
  return dedupeCheckInsByPersonPerDay(
    sortCheckInsDescending(
      log.filter((c) => !unitId || c.unitId === unitId),
    ),
  ).slice(0, limit);
}

export type PortalBootstrap = {
  networkId: string;
  networkName: string;
  defaultConnectFeePercent: number;
  defaultDailyFeePercent: number;
  defaultHealthFeePercent: number;
  networkConnectFeePercentOverride: number | null;
  networkDailyFeePercentOverride: number | null;
  activeUnitId: string;
  units: PortalPayload['units'];
  students: GymStudent[];
  payoutsByUnit: Record<string, MonthlyPayout>;
  payoutHistoryByUnit: Record<string, MonthlyPayout[]>;
  checkInLog: CheckInLogEntry[];
};

export function buildPortalPayload(bootstrap: PortalBootstrap, unitScope: UnitScope): PortalPayload {
  const { payoutsByUnit, payoutHistoryByUnit } = bootstrap;
  const history = payoutHistoryByUnit ?? {};

  if (unitScope === 'all') {
    return {
      loggedIn: true,
      networkId: bootstrap.networkId,
      networkName: bootstrap.networkName,
      defaultConnectFeePercent: bootstrap.defaultConnectFeePercent,
      defaultDailyFeePercent: bootstrap.defaultDailyFeePercent,
      defaultHealthFeePercent: bootstrap.defaultHealthFeePercent,
      networkConnectFeePercentOverride: bootstrap.networkConnectFeePercentOverride,
      networkDailyFeePercentOverride: bootstrap.networkDailyFeePercentOverride,
      activeUnitId: bootstrap.activeUnitId,
      unitScope: 'all',
      units: bootstrap.units,
      students: bootstrap.students,
      payout: aggregatePayouts(payoutsByUnit),
      payoutsByUnit,
      payoutHistoryByUnit: history,
      checkInLog: checkInsForPortal(bootstrap.checkInLog, undefined, PORTAL_LOG_LIMIT_ALL),
    };
  }

  const payout = payoutsByUnit[bootstrap.activeUnitId] ?? aggregatePayouts(payoutsByUnit);
  const students = bootstrap.students.filter((s) => s.unitId === bootstrap.activeUnitId);
  const checkInLog = checkInsForPortal(
    bootstrap.checkInLog,
    bootstrap.activeUnitId,
    PORTAL_LOG_LIMIT_UNIT,
  );

  return {
    loggedIn: true,
    networkId: bootstrap.networkId,
    networkName: bootstrap.networkName,
    defaultConnectFeePercent: bootstrap.defaultConnectFeePercent,
    defaultDailyFeePercent: bootstrap.defaultDailyFeePercent,
    defaultHealthFeePercent: bootstrap.defaultHealthFeePercent,
    networkConnectFeePercentOverride: bootstrap.networkConnectFeePercentOverride,
    networkDailyFeePercentOverride: bootstrap.networkDailyFeePercentOverride,
    activeUnitId: bootstrap.activeUnitId,
    unitScope: 'single',
    units: bootstrap.units,
    students,
    payout,
    payoutsByUnit,
    payoutHistoryByUnit: history,
    checkInLog,
  };
}

/** Converte resposta legada de /api/portal (sem bootstrap) em bootstrap parcial. */
export function bootstrapFromLegacyPortal(portal: PortalPayload): PortalBootstrap {
  const payoutsByUnit = portal.payoutsByUnit ?? { [portal.activeUnitId]: portal.payout };
  const payoutHistoryByUnit =
    portal.payoutHistoryByUnit ??
    Object.fromEntries(
      Object.entries(payoutsByUnit).map(([id, p]) => [id, [p]]),
    );
  return {
    networkId: portal.networkId,
    networkName: portal.networkName,
    defaultConnectFeePercent: portal.defaultConnectFeePercent ?? 20,
    defaultDailyFeePercent: portal.defaultDailyFeePercent ?? portal.defaultConnectFeePercent ?? 20,
    defaultHealthFeePercent:
      portal.defaultHealthFeePercent ??
      (IS_HEALTH_PORTAL
        ? getHealthFeePercent()
        : (portal.defaultDailyFeePercent ?? portal.defaultConnectFeePercent ?? 20)),
    networkConnectFeePercentOverride: portal.networkConnectFeePercentOverride ?? null,
    networkDailyFeePercentOverride: portal.networkDailyFeePercentOverride ?? null,
    activeUnitId: portal.activeUnitId,
    units: portal.units,
    students: portal.students,
    payoutsByUnit,
    payoutHistoryByUnit,
    checkInLog: portal.checkInLog,
  };
}

export function mergeBootstrapUnit(bootstrap: PortalBootstrap, unit: PortalPayload['units'][0]): PortalBootstrap {
  return {
    ...bootstrap,
    units: bootstrap.units.map((u) => (u.id === unit.id ? unit : u)),
  };
}
