/**
 * Testes unitários leves (executar com: npx tsx --test src/data/platformFeePolicy.test.ts)
 */
import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import { setConnectDomain } from './connectDomain';
import { portalFeePolicyFromView, resolveDailyFeePercentForUnit } from './platformFeePolicy';

describe('platformFeePolicy (portal saúde)', () => {
  it('corrige bootstrap legado que copiou dailyFee 20% para health', () => {
    setConnectDomain({ healthFeePercent: 35, connectFeePercent: 20, dailyFeePercent: 20 });
    const policy = portalFeePolicyFromView({
      defaultConnectFeePercent: 20,
      defaultDailyFeePercent: 20,
      defaultHealthFeePercent: 20,
      networkConnectFeePercentOverride: null,
      networkDailyFeePercentOverride: null,
    } as import('../types').PortalViewState);
    assert.equal(policy.defaultHealthFeePercent, 35);
    assert.equal(resolveDailyFeePercentForUnit(undefined, policy), 35);
  });

  it('respeita defaultHealthFeePercent explícito da API', () => {
    setConnectDomain({ healthFeePercent: 35, dailyFeePercent: 20 });
    const policy = portalFeePolicyFromView({
      defaultConnectFeePercent: 35,
      defaultDailyFeePercent: 35,
      defaultHealthFeePercent: 40,
      networkConnectFeePercentOverride: null,
      networkDailyFeePercentOverride: null,
    } as import('../types').PortalViewState);
    assert.equal(resolveDailyFeePercentForUnit(undefined, policy), 40);
  });

  it('aplica override de unidade', () => {
    setConnectDomain({ healthFeePercent: 35 });
    const policy = portalFeePolicyFromView({
      defaultConnectFeePercent: 35,
      defaultDailyFeePercent: 35,
      defaultHealthFeePercent: 35,
      networkConnectFeePercentOverride: null,
      networkDailyFeePercentOverride: null,
    } as import('../types').PortalViewState);
    assert.equal(
      resolveDailyFeePercentForUnit({ dailyFeePercentOverride: 25 } as import('../types').GymUnit, policy),
      25,
    );
  });
});