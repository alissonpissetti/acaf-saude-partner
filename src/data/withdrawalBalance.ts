import type { DailyPassSale } from '../types';

/** Estado da compensação Asaas de uma venda (espelho da API). */
export type SettlementStatus =
  | 'pending_payment'
  | 'pending_credit'
  | 'available'
  | 'reversed'
  | 'unlinked';

export type PayoutReleaseEntry = {
  id: string;
  unitId: string;
  kind: 'health_consultation' | 'daily_pass';
  saleDate: string;
  holderName: string;
  gross: number;
  feePercent: number;
  net: number;
  status: SettlementStatus;
  estimatedCreditDate?: string;
  creditDate?: string;
  availableAt?: string;
};

export type WithdrawalRecord = {
  id: string;
  createdAt: string;
  amount: number;
  allocations: { unitId: string; amount: number }[];
  payoutMethodId: string;
  payoutMethodLabel?: string;
  note?: string;
  status: 'registered' | 'processing' | 'paid' | 'cancelled';
};

/** GET /api/partner/withdrawals — saldo calculado na API a partir da compensação Asaas. */
export type WithdrawalBalance = {
  unitIds: string[];
  releasedGross: number;
  releasedPlatformFee: number;
  releasedNet: number;
  withdrawalsCommitted: number;
  available: number;
  pendingGross: number;
  pendingNet: number;
  pendingCount: number;
  nextEstimatedCreditDate: string | null;
  unlinkedNet: number;
  unlinkedCount: number;
  /**
   * Vendas sem data de liberação e sem previsão de recebimento (inclui sem cobrança vinculada):
   * nunca entram no saldo e não vêm em `entries` nem no extrato. Opcional para API antiga.
   */
  withoutForecastNet?: number;
  withoutForecastCount?: number;
  reversedNet: number;
  minWithdrawalAmount: number;
  entries: PayoutReleaseEntry[];
  withdrawals: WithdrawalRecord[];
};

export const EMPTY_WITHDRAWAL_BALANCE: WithdrawalBalance = {
  unitIds: [],
  releasedGross: 0,
  releasedPlatformFee: 0,
  releasedNet: 0,
  withdrawalsCommitted: 0,
  available: 0,
  pendingGross: 0,
  pendingNet: 0,
  pendingCount: 0,
  nextEstimatedCreditDate: null,
  unlinkedNet: 0,
  unlinkedCount: 0,
  withoutForecastNet: 0,
  withoutForecastCount: 0,
  reversedNet: 0,
  minWithdrawalAmount: 100,
  entries: [],
  withdrawals: [],
};

/** YYYY-MM-DD → dd/mm/aaaa sem fuso (evita voltar um dia). */
export function formatDateKeyBr(dateKey: string | null | undefined): string {
  const v = (dateKey ?? '').slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return m ? m[3] + '/' + m[2] + '/' + m[1] : '—';
}

export function settlementLabel(
  sale: Pick<DailyPassSale, 'settlementStatus' | 'estimatedCreditDate' | 'availableAt'>,
): { label: string; variant: 'pending' | 'active' | 'success' | 'danger' | 'muted' } {
  switch (sale.settlementStatus) {
    case 'available':
      return {
        label: sale.availableAt ? 'Liberado em ' + formatDateKeyBr(sale.availableAt) : 'Liberado para saque',
        variant: 'success',
      };
    case 'pending_credit':
      return {
        label: sale.estimatedCreditDate
          ? 'A compensar · previsão ' + formatDateKeyBr(sale.estimatedCreditDate)
          : 'A compensar no gateway',
        variant: 'active',
      };
    case 'pending_payment':
      return {
        label: sale.estimatedCreditDate
          ? 'Aguardando confirmação · previsão ' + formatDateKeyBr(sale.estimatedCreditDate)
          : 'Aguardando confirmação do pagamento',
        variant: 'pending',
      };
    case 'reversed':
      return { label: 'Estornado', variant: 'danger' };
    case 'unlinked':
      return { label: 'Sem cobrança vinculada', variant: 'muted' };
    default:
      return { label: '—', variant: 'muted' };
  }
}
