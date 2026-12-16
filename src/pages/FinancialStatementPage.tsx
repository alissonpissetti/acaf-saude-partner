import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { UnitScopeBanner } from '../components/UnitSwitcher';
import { platformFeeFromGross } from '../data/connectFees';
import { monthKeyFromDate } from '../data/financialForecast';
import {
  defaultStatementMonthIndex,
  enrichedConsolidatedPayoutHistory,
  listStatementMonths,
  payoutAtStatementIndex,
  resolveOpenMonthPayout,
} from '../data/payoutHistory';
import { payoutGrossSummary } from '../data/payoutGross';
import {
  buildStatementClosingDetail,
  statementFeePercentLabel,
} from '../data/statementAnalytics';
import {
  portalFeePolicyFromView,
  resolveConnectFeePercentForUnit,
  resolveDailyFeePercentForUnit,
} from '../data/platformFeePolicy';
import { IS_HEALTH_PORTAL } from '../config';
import { financialStatementPortalCopy } from '../data/portalCopy';
import { usePortal } from '../portalContext';
import { settlementLabel } from '../data/withdrawalBalance';
import { connectPlanName, formatBRL, type DailyPassSale } from '../types';
import './FinancialStatementPage.css';

const fsCopy = financialStatementPortalCopy;

const APPOINTMENT_TIME_ZONE = 'America/Sao_Paulo';

function formatHealthSaleAppointmentTime(sale: DailyPassSale): string | null {
  if (!sale.appointmentStartAt) return null;
  const start = new Date(sale.appointmentStartAt);
  if (Number.isNaN(start.getTime())) return null;
  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: APPOINTMENT_TIME_ZONE,
  };
  const startLabel = start.toLocaleTimeString('pt-BR', timeOpts);
  if (sale.appointmentEndAt) {
    const end = new Date(sale.appointmentEndAt);
    if (!Number.isNaN(end.getTime())) {
      return `${startLabel}–${end.toLocaleTimeString('pt-BR', timeOpts)}`;
    }
  }
  return startLabel;
}

function DailySaleBuyerCell({ sale }: { sale: DailyPassSale }) {
  if (!IS_HEALTH_PORTAL) {
    return <>{sale.studentName}</>;
  }
  const timeLabel = formatHealthSaleAppointmentTime(sale);
  const professional = sale.professionalName?.trim();
  const specialty = sale.specialty?.trim();
  if (!timeLabel && !professional && !specialty) {
    return <>{sale.studentName}</>;
  }
  const professionalLine =
    professional && specialty
      ? `${professional} · ${specialty}`
      : professional || specialty || '';
  return (
    <>
      <strong>{sale.studentName}</strong>
      {timeLabel ? (
        <span className="statement-row-detail">Horário: {timeLabel}</span>
      ) : null}
      {professionalLine ? (
        <span className="statement-row-detail">{professionalLine}</span>
      ) : null}
    </>
  );
}

export function FinancialStatementPage() {
  const { state, unit, isAllUnits } = usePortal();
  const { payout: currentPayout, payoutsByUnit: currentPayoutsByUnit, units, payoutHistoryByUnit } = state;
  const [searchParams, setSearchParams] = useSearchParams();
  const detailRef = useRef<HTMLElement>(null);

  const historyUnitIds = isAllUnits ? units.map((u) => u.id) : [state.activeUnitId];
  const monthOptions = useMemo(
    () => listStatementMonths(payoutHistoryByUnit, historyUnitIds),
    [payoutHistoryByUnit, historyUnitIds],
  );
  const maxIndex = Math.max(0, monthOptions.length - 1);
  const anchorKey = monthKeyFromDate(new Date());

  const defaultIndex = useMemo(
    () => (monthOptions.length ? defaultStatementMonthIndex(monthOptions) : 0),
    [monthOptions],
  );

  const indexFromUrl = useMemo(() => {
    const raw = searchParams.get('mes')?.trim();
    if (!raw || monthOptions.length === 0) return defaultIndex;
    if (/^\d{4}-\d{2}$/.test(raw)) {
      const found = monthOptions.findIndex((o) => o.monthKey === raw);
      if (found >= 0) return found;
    }
    const legacy = parseInt(raw, 10);
    if (!Number.isNaN(legacy) && legacy >= 0 && legacy <= maxIndex) {
      return legacy;
    }
    return defaultIndex;
  }, [searchParams, monthOptions, defaultIndex, maxIndex]);

  const [monthIndex, setMonthIndex] = useState(indexFromUrl);

  useEffect(() => {
    setMonthIndex(indexFromUrl);
  }, [indexFromUrl, historyUnitIds.join(',')]);

  const selectedOption = monthOptions[monthIndex];
  const isFutureMonth = selectedOption ? selectedOption.monthKey > anchorKey : false;

  const rawPayout = useMemo(() => {
    if (!selectedOption) {
      return { payout: currentPayout, payoutsByUnit: currentPayoutsByUnit };
    }
    return payoutAtStatementIndex(
      payoutHistoryByUnit,
      historyUnitIds,
      selectedOption,
      anchorKey,
      currentPayoutsByUnit,
    );
  }, [
    selectedOption,
    payoutHistoryByUnit,
    historyUnitIds,
    anchorKey,
    currentPayoutsByUnit,
    currentPayout,
  ]);

  const payout = useMemo(() => {
    if (isFutureMonth) return rawPayout.payout;
    return resolveOpenMonthPayout(
      rawPayout.payout,
      state.students,
      historyUnitIds,
      payoutHistoryByUnit,
      currentPayoutsByUnit,
    );
  }, [
    isFutureMonth,
    rawPayout.payout,
    state.students,
    historyUnitIds,
    payoutHistoryByUnit,
    currentPayoutsByUnit,
  ]);

  const payoutsByUnit = useMemo(() => {
    if (isFutureMonth) return rawPayout.payoutsByUnit;
    return Object.fromEntries(
      Object.entries(rawPayout.payoutsByUnit).map(([id, p]) => [
        id,
        resolveOpenMonthPayout(p, state.students, [id], payoutHistoryByUnit, currentPayoutsByUnit),
      ]),
    );
  }, [
    isFutureMonth,
    rawPayout.payoutsByUnit,
    state.students,
    payoutHistoryByUnit,
    currentPayoutsByUnit,
  ]);

  const gross = payoutGrossSummary(payout);

  const statementCtx = useMemo(
    () => ({
      units: state.units,
      policy: portalFeePolicyFromView(state),
      activeUnitId: state.activeUnitId,
      isAllUnits,
      healthPortal: IS_HEALTH_PORTAL,
    }),
    [
      state.units,
      state.activeUnitId,
      state.defaultConnectFeePercent,
      state.defaultDailyFeePercent,
      state.defaultHealthFeePercent,
      state.networkConnectFeePercentOverride,
      state.networkDailyFeePercentOverride,
      isAllUnits,
    ],
  );

  const feeSummary = useMemo(
    () => statementFeePercentLabel(statementCtx, payoutsByUnit),
    [statementCtx, payoutsByUnit],
  );

  const closing = useMemo(
    () => buildStatementClosingDetail(payout, payoutsByUnit, statementCtx),
    [payout, payoutsByUnit, statementCtx],
  );

  const connectPlanFeePct =
    closing.closingRows.find((r) => r.id === 'connect-plan')?.feePercentApplied ??
    resolveConnectFeePercentForUnit(unit, portalFeePolicyFromView(state));
  const historyRows = useMemo(
    () =>
      enrichedConsolidatedPayoutHistory(
        payoutHistoryByUnit,
        historyUnitIds,
        state.students,
        currentPayoutsByUnit,
        monthOptions,
        anchorKey,
      ),
    [payoutHistoryByUnit, historyUnitIds, state.students, currentPayoutsByUnit, monthOptions, anchorKey],
  );

  const selectMonth = (index: number, scrollToDetail = false) => {
    const next = Math.min(Math.max(0, index), maxIndex);
    setMonthIndex(next);
    const key = monthOptions[next]?.monthKey;
    setSearchParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        if (key && next === defaultIndex) {
          p.delete('mes');
        } else if (key) {
          p.set('mes', key);
        }
        return p;
      },
      { replace: true },
    );
    if (scrollToDetail) {
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const statusClass =
    payout.status === 'paid'
      ? 'badge badge-paid'
      : payout.status === 'processing'
        ? 'badge badge-processing'
        : 'badge badge-open';

  const statusLabel =
    payout.status === 'paid' ? 'Pago' : payout.status === 'processing' ? 'Em processamento' : 'Em aberto';

  const selectedLabel = selectedOption?.monthLabel ?? payout.monthLabel;
  const summaryGross = IS_HEALTH_PORTAL ? gross.dailyGross : gross.totalGross;
  const footGross = IS_HEALTH_PORTAL ? closing.totals.dailyGross : closing.totals.totalGross;
  const footPlatformFee = IS_HEALTH_PORTAL
    ? (closing.closingRows.find((r) => r.id === 'daily')?.platformFee ?? 0)
    : closing.totals.totalPlatformFee;
  const footNet = IS_HEALTH_PORTAL
    ? (closing.closingRows.find((r) => r.id === 'total')?.net ?? 0)
    : closing.totals.totalNet;

  return (
    <div className="page-stack">
      <UnitScopeBanner />
      <header className="statement-header">
        <div>
          <h1 className="page-title">Extrato financeiro</h1>
          <p className="page-subtitle">{fsCopy.pageSubtitle}</p>
        </div>
        {monthOptions.length > 0 && (
          <div className="statement-month-picker">
            <label className="statement-month-label" htmlFor="statement-month-select">
              Mês de referência
            </label>
            <div className="statement-month-controls">
              <button
                type="button"
                className="statement-month-nav"
                aria-label="Mês anterior"
                disabled={monthIndex <= 0}
                onClick={() => selectMonth(monthIndex - 1, true)}
              >
                ‹
              </button>
              <select
                id="statement-month-select"
                className="statement-month-select"
                value={monthIndex}
                onChange={(e) => selectMonth(parseInt(e.target.value, 10), true)}
              >
                {monthOptions.map((m) => (
                  <option key={m.monthKey} value={m.index}>
                    {m.monthLabel}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="statement-month-nav"
                aria-label="Próximo mês"
                disabled={monthIndex >= maxIndex}
                onClick={() => selectMonth(monthIndex + 1, true)}
              >
                ›
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="card">
        <div className="statement-summary-head">
          <div>
            <h2 className="section-title">{selectedLabel || payout.monthLabel}</h2>
            <span className={statusClass}>{statusLabel}</span>
            {payout.status === 'paid' ? (
              <p className="statement-archived-hint">Período fechado · somente leitura</p>
            ) : null}
            {isFutureMonth ? (
              <p className="statement-archived-hint">Projeção futura · valores zerados até o mês começar</p>
            ) : null}
          </div>
          <div className="statement-summary-total">
            <div className="statement-summary-value">{formatBRL(summaryGross)}</div>
            <div className="page-subtitle">Total bruto no período</div>
          </div>
        </div>

        <div className="stat-grid" style={{ marginTop: 24 }}>
          <div className="stat-card">
            <div className="value">{formatBRL(gross.dailyGross)}</div>
            <div className="label">{fsCopy.summaryDailyLabel}</div>
          </div>
          {!fsCopy.hidePlanSummary ? (
            <div className="stat-card">
              <div className="value">{formatBRL(gross.connectGross)}</div>
              <div className="label">Planos · valor dos planos</div>
            </div>
          ) : null}
        </div>
      </div>

      <section ref={detailRef} className="card statement-detail-card" id="statement-detail">
        <div className="statement-detail-head">
          <h2 className="section-title">Fechamento analítico · {selectedLabel}</h2>
          <p className="page-subtitle statement-detail-hint">{fsCopy.closingHint}</p>
        </div>

        <div className="table-wrap statement-detail-table-wrap">
          <table className="data-table statement-closing-table">
            <thead>
              <tr>
                <th>Linha do fechamento</th>
                <th>Bruto</th>
                <th>Taxa da plataforma</th>
                <th>Repasse líquido</th>
              </tr>
            </thead>
            <tbody>
              {closing.closingRows.map((row) => (
                <tr key={row.id} className={row.emphasis ? 'statement-closing-total-row' : undefined}>
                  <td>
                    <strong>{row.label}</strong>
                    {row.detail ? <span className="statement-row-detail">{row.detail}</span> : null}
                  </td>
                  <td>{formatBRL(row.gross)}</td>
                  <td>
                    {formatBRL(row.platformFee)}
                    <span className="statement-row-detail"> ({row.feePercentApplied}%)</span>
                  </td>
                  <td>{formatBRL(row.net)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!fsCopy.hidePlansByTypeSection ? (
          <>
            <h3 className="statement-subsection-title">Planos por tipo · {selectedLabel}</h3>
            <div className="table-wrap statement-detail-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Plano</th>
                    <th>Assíduos</th>
                    <th>Check-ins</th>
                    <th>Plano aluno</th>
                    <th>Benefício corp.</th>
                    <th>Total bruto</th>
                    <th>Taxa da plataforma ({connectPlanFeePct}%)</th>
                    <th>Repasse</th>
                  </tr>
                </thead>
                <tbody>
                  {closing.planRows.length === 0 && (
                    <tr>
                      <td colSpan={8} style={{ color: 'var(--text-muted)' }}>
                        Nenhum plano neste período.
                      </td>
                    </tr>
                  )}
                  {closing.planRows.map((line) => (
                    <tr key={line.connectPlanId}>
                      <td>{connectPlanName(line.connectPlanId)}</td>
                      <td>{line.activeMembers}</td>
                      <td>{line.checkIns}</td>
                      <td>{formatBRL(line.planPrice)}</td>
                      <td>{formatBRL(line.corporatePerMember)}</td>
                      <td>{formatBRL(line.lineGross)}</td>
                      <td>{formatBRL(line.platformFee)}</td>
                      <td>{formatBRL(line.lineNet)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        <h3 className="statement-subsection-title">{fsCopy.dailySectionTitle(closing.dailySalesCount)}</h3>
        <div className="table-wrap statement-detail-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Data</th>
                <th>{fsCopy.dailyTableBuyer}</th>
                <th>{fsCopy.dailyTableValue}</th>
                <th>Taxa (por venda)</th>
                <th>Repasse</th>
                <th title="Saque liberado quando o gateway (Asaas) compensa o pagamento">Compensação</th>
              </tr>
            </thead>
            <tbody>
              {closing.dailySales.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)' }}>
                    {fsCopy.dailyEmpty}
                  </td>
                </tr>
              )}
              {closing.dailySales.map((sale) => {
                const saleUnit = sale.unitId
                  ? state.units.find((u) => u.id === sale.unitId)
                  : unit;
                const pct = resolveDailyFeePercentForUnit(saleUnit, statementCtx.policy);
                const fee = platformFeeFromGross(sale.gross, pct);
                const net = sale.gross - fee;
                return (
                  <tr key={sale.id}>
                    <td>{new Date(sale.date).toLocaleDateString('pt-BR')}</td>
                    <td>
                      <DailySaleBuyerCell sale={sale} />
                    </td>
                    <td>{formatBRL(sale.gross)}</td>
                    <td>
                      {formatBRL(fee)}
                      <span className="statement-row-detail"> ({pct}%)</span>
                    </td>
                    <td>{formatBRL(net)}</td>
                    <td>
                      {(() => {
                        const st = settlementLabel(sale);
                        return (
                          <span className={`statement-settlement statement-settlement--${st.variant}`}>
                            {st.label}
                          </span>
                        );
                      })()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="statement-detail-foot">
          <div className="statement-detail-foot-item">
            <span>Total bruto</span>
            <strong>{formatBRL(footGross)}</strong>
          </div>
          <div className="statement-detail-foot-item">
            <span>Taxa da plataforma ({feeSummary})</span>
            <strong>{formatBRL(footPlatformFee)}</strong>
          </div>
          <div className="statement-detail-foot-item statement-detail-foot-total">
            <span>Repasse líquido estimado</span>
            <strong>{formatBRL(footNet)}</strong>
          </div>
        </div>
      </section>

      {isAllUnits && (
        <div className="card">
          <h2 className="section-title">Extrato por unidade · {selectedLabel}</h2>
          <div className="table-wrap" style={{ marginTop: 16, border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>{IS_HEALTH_PORTAL ? 'Atendimento' : 'Unidade'}</th>
                  <th>{fsCopy.unitBreakdownConsultas}</th>
                  {!fsCopy.hideUnitPlanColumn ? <th>Planos alunos</th> : null}
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => {
                  const p = payoutsByUnit[u.id];
                  if (!p) return null;
                  const unitGross = payoutGrossSummary(p);
                  return (
                    <tr key={u.id}>
                      <td>{u.unitName}</td>
                      <td>{formatBRL(unitGross.dailyGross)}</td>
                      {!fsCopy.hideUnitPlanColumn ? (
                        <td>{formatBRL(unitGross.connectGross)}</td>
                      ) : null}
                      <td>{formatBRL(fsCopy.hideUnitPlanColumn ? unitGross.dailyGross : unitGross.totalGross)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {historyRows.length > 0 && (
        <div className="card">
          <h2 className="section-title">Linha do tempo · {historyRows.length} períodos</h2>
          <p className="page-subtitle statement-history-hint">
            Clique em um período para abrir o extrato analítico (passado, mês atual ou meses futuros
            projetados).
          </p>
          <div className="table-wrap" style={{ marginTop: 16, border: 'none' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Período</th>
                  <th>{fsCopy.timelineConsultas}</th>
                  {!fsCopy.hideTimelinePlanColumn ? <th>Planos</th> : null}
                  <th>Total bruto</th>
                  <th>Líquido</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row, rowIndex) => {
                  const selected = rowIndex === monthIndex;
                  const rowKey = monthOptions[rowIndex]?.monthKey ?? row.monthLabel;
                  return (
                    <tr
                      key={rowKey}
                      className={selected ? 'statement-history-row-active' : 'statement-history-row'}
                      onClick={() => selectMonth(rowIndex, true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          selectMonth(rowIndex, true);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-current={selected ? 'true' : undefined}
                      aria-label={`Ver extrato de ${row.monthLabel}`}
                    >
                      <td>{row.monthLabel}</td>
                      <td>{formatBRL(row.dailyGross)}</td>
                      {!fsCopy.hideTimelinePlanColumn ? <td>{formatBRL(row.connectGross)}</td> : null}
                      <td>{formatBRL(fsCopy.hideTimelinePlanColumn ? row.dailyGross : row.totalGross)}</td>
                      <td>{formatBRL(row.totalNet)}</td>
                      <td>
                        <span
                          className={
                            row.status === 'paid'
                              ? 'badge badge-paid'
                              : row.status === 'processing'
                                ? 'badge badge-processing'
                                : 'badge badge-open'
                          }
                        >
                          {row.status === 'paid' ? 'Fechado' : row.status === 'processing' ? 'Processando' : 'Em aberto'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

/** @deprecated rota antiga */
export const PayoutsPage = FinancialStatementPage;
