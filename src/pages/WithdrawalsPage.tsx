import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FocusEvent } from 'react';
import { Link } from 'react-router-dom';
import { UnitScopeBanner } from '../components/UnitSwitcher';
import { PixDestinationField } from '../components/PixDestinationField';
import { createWithdrawal, fetchWithdrawalBalance } from '../api/client';
import {
  amountFromDigitStream,
  formatBrlInputDigits,
  roundBrlAmount,
} from '../data/currencyInput';
import {
  defaultPayoutMethod,
  loadPayoutMethods,
  payoutMethodSummary,
  type PayoutMethod,
} from '../data/payoutMethods';
import { isWithdrawalPending } from '../data/withdrawalEligibility';
import {
  EMPTY_WITHDRAWAL_BALANCE,
  formatDateKeyBr,
  settlementLabel,
  type WithdrawalBalance,
} from '../data/withdrawalBalance';
import {
  WITHDRAWAL_FLOW_STEP_LABELS,
  withdrawalStatusUi,
  withdrawalStepIndices,
} from '../data/withdrawalStatus';
import { useFlash } from '../flashContext';
import { usePortal } from '../portalContext';
import { formatBRL } from '../types';
import './WithdrawalsPage.css';

function formatTagPlayPercent(rate: number): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(rate);
}

export function WithdrawalsPage() {
  const flash = useFlash();
  const { state, isAllUnits } = usePortal();
  const [payoutMethods, setPayoutMethods] = useState<PayoutMethod[]>(() => loadPayoutMethods());
  const [balance, setBalance] = useState<WithdrawalBalance>(EMPTY_WITHDRAWAL_BALANCE);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [selectedPayoutMethodId, setSelectedPayoutMethodId] = useState(
    () => defaultPayoutMethod(loadPayoutMethods())?.id ?? '',
  );
  const [amountDisplay, setAmountDisplay] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const methods = loadPayoutMethods();
    setPayoutMethods(methods);
    setSelectedPayoutMethodId((current) => {
      if (current && methods.some((m) => m.id === current)) return current;
      return defaultPayoutMethod(methods)?.id ?? '';
    });
  }, []);

  const scope = isAllUnits ? 'all' : 'single';

  const reloadBalance = async () => {
    try {
      setBalance(await fetchWithdrawalBalance(scope));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível carregar o saldo.');
    } finally {
      setBalanceLoading(false);
    }
  };

  useEffect(() => {
    setBalanceLoading(true);
    void reloadBalance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope, state.activeUnitId]);

  /** Saques em andamento (pagos e cancelados saem da lista). */
  const withdrawals = useMemo(
    () => balance.withdrawals.filter((w) => isWithdrawalPending(w.status)),
    [balance.withdrawals],
  );
  const pendingEntries = useMemo(
    () =>
      balance.entries.filter(
        (e) => e.status === 'pending_credit' || e.status === 'pending_payment',
      ),
    [balance.entries],
  );
  // API antiga não manda withoutForecast*: cai para as vendas sem cobrança vinculada.
  const withoutForecastCount = balance.withoutForecastCount ?? balance.unlinkedCount;
  const withoutForecastNet = balance.withoutForecastNet ?? balance.unlinkedNet;
  const releasedFeeRate =
    balance.releasedGross > 0
      ? Math.round((balance.releasedPlatformFee / balance.releasedGross) * 10000) / 100
      : 0;
  const eligibility = {
    availableForWithdrawal: balance.available,
    minWithdrawalAmount: balance.minWithdrawalAmount,
    maxWithdrawalAmount: balance.available > 0 ? balance.available : null,
  };

  const noPixDestination = payoutMethods.length === 0 || !selectedPayoutMethodId;
  const formDisabled = balanceLoading || eligibility.availableForWithdrawal <= 0 || noPixDestination;

  const parseAmount = (raw = amountDisplay): number => {
    const digits = raw.replace(/\D/g, '');
    if (!digits) return NaN;
    return amountFromDigitStream(digits);
  };

  const onAmountInput = (ev: ChangeEvent<HTMLInputElement>) => {
    let digits = ev.target.value.replace(/\D/g, '').slice(0, 14);
    if (!digits) {
      setAmountDisplay('');
      ev.target.value = '';
      return;
    }
    const formatted = formatBrlInputDigits(amountFromDigitStream(digits));
    setAmountDisplay(formatted);
    ev.target.value = formatted;
    const len = ev.target.value.length;
    queueMicrotask(() => ev.target.setSelectionRange(len, len));
  };

  const onAmountBlur = (ev: FocusEvent<HTMLInputElement>) => {
    if (!ev.target.value.replace(/\D/g, '')) {
      setAmountDisplay('');
      ev.target.value = '';
    }
  };

  const resetAmountField = () => {
    setAmountDisplay('');
    queueMicrotask(() => {
      if (amountInputRef.current) amountInputRef.current.value = '';
    });
  };

  const submitWithdrawal = () => {
    setError('');

    const payoutMethodId = selectedPayoutMethodId;
    if (!payoutMethodId) {
      setError('Cadastre e selecione uma chave Pix em Chaves Pix.');
      return;
    }

    const netAmount = roundBrlAmount(parseAmount());
    if (!Number.isFinite(netAmount) || netAmount <= 0) {
      setError('Informe um valor válido.');
      return;
    }

    const cents = (n: number) => Math.round(n * 100);
    if (cents(netAmount) < cents(eligibility.minWithdrawalAmount)) {
      setError(`Valor mínimo para saque: ${formatBRL(eligibility.minWithdrawalAmount)}.`);
      return;
    }
    if (
      eligibility.maxWithdrawalAmount != null &&
      cents(netAmount) > cents(eligibility.maxWithdrawalAmount)
    ) {
      setError(`Valor máximo por solicitação: ${formatBRL(eligibility.maxWithdrawalAmount)}.`);
      return;
    }
    if (cents(netAmount) > cents(eligibility.availableForWithdrawal)) {
      setError(`Saldo disponível para saque: ${formatBRL(eligibility.availableForWithdrawal)}.`);
      return;
    }

    setSubmitting(true);
    const method = payoutMethods.find((m) => m.id === payoutMethodId);
    void createWithdrawal({
      amount: netAmount,
      payoutMethodId,
      payoutMethodLabel: method ? payoutMethodSummary(method) : undefined,
      note: note.trim() || undefined,
      scope,
    })
      .then((res) => {
        setBalance(res.balance);
        resetAmountField();
        setNote('');
        flash.success('Saque registrado. Acompanhe o andamento na lista abaixo.');
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Não foi possível registrar o saque.');
        void reloadBalance();
      })
      .finally(() => setSubmitting(false));
  };

  const destinationLabel = (methodId: string, fallback?: string) => {
    const method = payoutMethods.find((m) => m.id === methodId);
    return method ? payoutMethodSummary(method) : fallback || '—';
  };

  return (
    <div className="page-stack withdrawals-page">
      <UnitScopeBanner />
      <header>
        <h1 className="page-title">Saques</h1>
        <p className="page-subtitle">
          Solicite repasse via Pix com base no{' '}
          <Link to="/financeiro/extrato">extrato financeiro</Link>. Cadastre destinos em{' '}
          <Link to="/financeiro/chaves-pix">Chaves Pix</Link>. Cada pagamento feito no app fica
          disponível para saque quando o gateway (Asaas) compensa o valor, já descontada a taxa da
          plataforma.
        </p>
      </header>

      <section className="withdrawals-section" aria-labelledby="withdrawals-new-title">
        <h2 id="withdrawals-new-title" className="withdrawals-section-title">
          <span className="withdrawals-section-icon" aria-hidden="true">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
          </span>
          Novo saque
        </h2>

        <p className="withdrawals-pix-hint">
          Selecione uma das chaves já cadastradas. Para incluir ou editar destinos, use{' '}
          <Link to="/financeiro/chaves-pix">Chaves Pix</Link>.
        </p>

        <form
          className="withdrawals-form card"
          onSubmit={(ev) => {
            ev.preventDefault();
            submitWithdrawal();
          }}
        >
          <div className="withdrawals-balance" aria-live="polite">
            <p className="withdrawals-balance-title">Saldo para saque</p>
            <p className="withdrawals-balance-main">
              {formatBRL(eligibility.availableForWithdrawal)}
              <span className="withdrawals-balance-label">disponível agora</span>
            </p>

            <div className="withdrawals-balance-sheet">
              <div className="withdrawals-sheet-row">
                <span className="withdrawals-sheet-label">
                  Compensado no gateway (bruto)
                  <span className="withdrawals-sheet-sublabel">pagamentos já creditados pelo Asaas</span>
                </span>
                <span className="withdrawals-sheet-val">{formatBRL(balance.releasedGross)}</span>
              </div>
              {balance.releasedPlatformFee > 0 ? (
                <div className="withdrawals-sheet-row withdrawals-sheet-row--minus">
                  <span className="withdrawals-sheet-label">
                    Taxa da plataforma
                    <span className="withdrawals-sheet-sublabel">
                      ({formatTagPlayPercent(releasedFeeRate)}% sobre o bruto compensado)
                    </span>
                  </span>
                  <span className="withdrawals-sheet-val withdrawals-sheet-val--deduct">
                    {formatBRL(balance.releasedPlatformFee)}
                  </span>
                </div>
              ) : null}
              <div className="withdrawals-sheet-row withdrawals-sheet-row--subtotal">
                <span className="withdrawals-sheet-label">Líquido liberado</span>
                <span className="withdrawals-sheet-val">{formatBRL(balance.releasedNet)}</span>
              </div>
              {balance.withdrawalsCommitted > 0 ? (
                <div className="withdrawals-sheet-row withdrawals-sheet-row--minus">
                  <span className="withdrawals-sheet-label">Saques solicitados ou pagos</span>
                  <span className="withdrawals-sheet-val withdrawals-sheet-val--deduct">
                    {formatBRL(balance.withdrawalsCommitted)}
                  </span>
                </div>
              ) : null}
              {balance.pendingCount > 0 ? (
                <div className="withdrawals-sheet-row">
                  <span className="withdrawals-sheet-label">
                    A liberar (líquido)
                    <span className="withdrawals-sheet-sublabel">
                      {balance.pendingCount} pagamento(s) aguardando compensação
                      {balance.nextEstimatedCreditDate
                        ? ` · próxima previsão ${formatDateKeyBr(balance.nextEstimatedCreditDate)}`
                        : ''}
                    </span>
                  </span>
                  <span className="withdrawals-sheet-val">{formatBRL(balance.pendingNet)}</span>
                </div>
              ) : null}
            </div>

            <p className="withdrawals-balance-limits">
              <span className="withdrawals-balance-limits-label">Por solicitação:</span>
              mín. {formatBRL(eligibility.minWithdrawalAmount)}
              {eligibility.maxWithdrawalAmount != null ? (
                <>
                  <span className="withdrawals-balance-limits-dot">·</span>
                  máx. {formatBRL(eligibility.maxWithdrawalAmount)}
                </>
              ) : null}
            </p>

            <details className="withdrawals-balance-more">
              <summary className="withdrawals-balance-more-summary">
                Detalhes técnicos do cálculo
              </summary>
              <div className="withdrawals-balance-more-body">
                {pendingEntries.length > 0 ? (
                  <ul className="withdrawals-balance-more-list">
                    {pendingEntries.slice(0, 20).map((e) => (
                      <li key={e.id}>
                        <span>
                          {formatDateKeyBr(e.saleDate)} · {e.holderName} ·{' '}
                          {settlementLabel({
                            settlementStatus: e.status,
                            estimatedCreditDate: e.estimatedCreditDate,
                            availableAt: e.availableAt,
                          }).label}
                        </span>
                        <span className="withdrawals-balance-more-val">{formatBRL(e.net)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="withdrawals-balance-more-note">
                  Cada pagamento do app entra no saldo quando o Asaas confirma a compensação e informa a
                  data de liberação (crédito na conta), a partir dessa data. PIX costuma compensar no mesmo
                  dia; cartão de crédito segue a data prevista de crédito do Asaas. Pagamentos sem data de
                  liberação nem previsão de recebimento não entram no saldo nem no extrato. Estornos saem
                  do saldo automaticamente. Saques solicitados reservam o valor até serem pagos ou
                  cancelados.
                  {withoutForecastCount > 0
                    ? ` ${withoutForecastCount} lançamento(s) sem data de liberação nem previsão de recebimento no gateway (${formatBRL(withoutForecastNet)}) ficaram fora do saldo e do extrato.`
                    : ''}
                </p>
              </div>
            </details>
          </div>

          <div className="withdrawals-form-fields">
            <div className="field">
              <label htmlFor="withdrawal-pix">Destino (Pix)</label>
              <PixDestinationField
                id="withdrawal-pix"
                methods={payoutMethods}
                selectedMethodId={selectedPayoutMethodId}
                disabled={formDisabled}
                onSelectMethod={setSelectedPayoutMethodId}
              />
            </div>

            <div className="field">
              <label htmlFor="withdrawal-amount">Valor do saque</label>
              <div className="withdrawals-amount-field">
                <span className="withdrawals-currency-prefix" aria-hidden="true">
                  R$
                </span>
                <input
                  ref={amountInputRef}
                  id="withdrawal-amount"
                  className="withdrawals-input-amount"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="0,00"
                  disabled={formDisabled}
                  onChange={onAmountInput}
                  onBlur={onAmountBlur}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="withdrawal-note">Observação (opcional)</label>
              <input
                id="withdrawal-note"
                className="withdrawals-text-input"
                type="text"
                maxLength={500}
                value={note}
                disabled={formDisabled}
                onChange={(ev) => setNote(ev.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            className="btn btn-primary withdrawals-submit"
            disabled={submitting || formDisabled}
          >
            {submitting ? 'Registrando…' : 'Registrar saque'}
          </button>

          {error ? (
            <div className="withdrawals-form-alert" role="alert">
              <p className="withdrawals-form-alert-text">{error}</p>
            </div>
          ) : null}
        </form>
      </section>

      <section className="withdrawals-section" aria-labelledby="withdrawals-list-title">
        <h2 id="withdrawals-list-title" className="withdrawals-section-title">
          Saques em andamento
        </h2>
        <p className="withdrawals-list-lead">
          Solicitações pendentes ou em processamento. Saques já pagos são removidos desta lista.
        </p>

        {withdrawals.length === 0 ? (
          <div className="withdrawals-empty card">Nenhum saque em andamento.</div>
        ) : (
          <div className="withdrawals-table-wrap card">
            <table className="withdrawals-table data-table">
              <thead>
                <tr>
                  <th>Destino</th>
                  <th>Valor</th>
                  <th>Andamento</th>
                  <th>Data</th>
                  <th>Obs.</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => {
                  const su = withdrawalStatusUi(w.status);
                  return (
                    <tr key={w.id}>
                      <td>{destinationLabel(w.payoutMethodId, w.payoutMethodLabel)}</td>
                      <td>{formatBRL(w.amount)}</td>
                      <td className="withdrawals-status-cell">
                        <span className={`withdrawals-badge withdrawals-badge--${su.variant}`}>
                          {su.label}
                        </span>
                        {su.stepIndex >= 0 ? (
                          <div
                            className="withdrawals-steps"
                            role="group"
                            aria-label={`Andamento: etapa ${su.stepIndex + 1} de ${su.stepTotal}`}
                          >
                            {withdrawalStepIndices(su.stepTotal).map((i) => (
                              <span
                                key={i}
                                className={`withdrawals-step${i < su.stepIndex ? ' withdrawals-step--done' : ''}${i === su.stepIndex ? ' withdrawals-step--current' : ''}`}
                                title={WITHDRAWAL_FLOW_STEP_LABELS[i]}
                              />
                            ))}
                          </div>
                        ) : null}
                        <p className="withdrawals-status-desc">{su.description}</p>
                      </td>
                      <td>
                        {new Date(w.createdAt).toLocaleString('pt-BR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td>{w.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
