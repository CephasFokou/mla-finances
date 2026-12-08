import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { FilterBar, FilterField, FilterTabs } from '../../components/ui/FilterBar'
import { Icon } from '../../components/ui/Icon'
import { IconButton } from '../../components/ui/IconButton'
import ui from '../../components/ui/ui.module.scss'
import {
  useCancelPaymentTransactionMutation,
  useConfirmPaymentTransactionMutation,
  usePaymentTransactionsQuery,
  useRecheckPaymentTransactionMutation,
} from '../../features/payment-transactions/hooks'
import type {
  PaymentTransactionResponse,
  PaymentTransactionStatus,
} from '../../features/payment-transactions/types'
import { ApiError } from '../../lib/apiClient'
import { formatDateTime, formatFcfa, formatMonthKeyWithYear, personLabel } from '../../lib/format'
import styles from './PaymentTransactionsPage.module.scss'
import { useHasPermission } from '../../store/authStore'

const PAGE_SIZE = 20
// Onglets toujours visibles ; échoués et annulés sont dans le panneau « Filtres ».
const MAIN_STATUSES: PaymentTransactionStatus[] = ['PENDING', 'PROCESSING', 'CONFIRMED']
const OTHER_STATUSES: PaymentTransactionStatus[] = ['FAILED', 'CANCELLED']

const PILL_VARIANT: Record<PaymentTransactionStatus, string | undefined> = {
  PENDING: ui.pillAmber,
  PROCESSING: ui.pillNavy,
  CONFIRMED: ui.pillGreen,
  FAILED: ui.pillRed,
  CANCELLED: ui.pillGrey,
}

type PendingConfirm = { transaction: PaymentTransactionResponse }

const monthsLabel = (months: string[]) => months.map(formatMonthKeyWithYear).join(', ')
type PendingCancel = { transaction: PaymentTransactionResponse }

// Vue back-office des dons publics (PaymentTransaction). Mode manuel (PENDING) : confirmer crée une
// Contribution réelle, annuler ne touche jamais le solde. Mode en ligne (PawaPay, PROCESSING) : le
// statut est piloté par le prestataire — ici on peut seulement forcer une relecture (« Vérifier le
// statut ») et, si le don est resté sans réponse au-delà du délai de réconciliation (« à vérifier »),
// l'abandonner.
export function PaymentTransactionsPage() {
  const { t } = useTranslation()
  const canManage = useHasPermission('MANAGE_CONTRIBUTIONS')
  const [page, setPage] = useState(0)
  const [status, setStatus] = useState<PaymentTransactionStatus | ''>('')

  const { data, isLoading, isError, isFetching } = usePaymentTransactionsQuery({
    status: status || undefined,
    page,
    size: PAGE_SIZE,
  })

  const confirmMutation = useConfirmPaymentTransactionMutation()
  const cancelMutation = useCancelPaymentTransactionMutation()
  const recheckMutation = useRecheckPaymentTransactionMutation()
  const [rowError, setRowError] = useState<{ id: number; message: string } | null>(null)

  const runRecheck = async (transaction: PaymentTransactionResponse) => {
    setRowError(null)
    try {
      await recheckMutation.mutateAsync(transaction.id)
    } catch (error) {
      setRowError({
        id: transaction.id,
        message: error instanceof ApiError ? error.message : t('paymentTransactions.actionError'),
      })
    }
  }

  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null)
  const [pendingCancel, setPendingCancel] = useState<PendingCancel | null>(null)
  const [cancelReason, setCancelReason] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const hasFilters = !!status

  const setFilter = (value: PaymentTransactionStatus | '') => {
    setPage(0)
    setStatus(value)
  }

  const resetFilters = () => {
    setPage(0)
    setStatus('')
  }

  const closeConfirmDialog = () => {
    setPendingConfirm(null)
    setActionError(null)
  }

  const closeCancelDialog = () => {
    setPendingCancel(null)
    setCancelReason('')
    setActionError(null)
  }

  const runConfirm = async () => {
    if (!pendingConfirm) return
    setActionError(null)
    try {
      await confirmMutation.mutateAsync(pendingConfirm.transaction.id)
      closeConfirmDialog()
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : t('paymentTransactions.actionError'))
    }
  }

  const runCancel = async () => {
    if (!pendingCancel) return
    setActionError(null)
    try {
      await cancelMutation.mutateAsync({ id: pendingCancel.transaction.id, input: { reason: cancelReason } })
      closeCancelDialog()
    } catch (error) {
      setActionError(error instanceof ApiError ? error.message : t('paymentTransactions.actionError'))
    }
  }

  return (
    <section>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('paymentTransactions.title')}</h1>
          {data && <p>{t('paymentTransactions.count', { count: data.totalElements })}</p>}
        </div>
      </header>

      <FilterBar
        primary={
          <FilterTabs<PaymentTransactionStatus | ''>
            label={t('paymentTransactions.columns.status')}
            value={(OTHER_STATUSES as string[]).includes(status) ? '' : status}
            onChange={setFilter}
            options={[
              { value: '', label: t('paymentTransactions.filters.all') },
              ...MAIN_STATUSES.map((s) => ({ value: s, label: t(`paymentTransactions.tabs.${s}`) })),
            ]}
          />
        }
        activeCount={(OTHER_STATUSES as string[]).includes(status) ? 1 : 0}
        onReset={() => setFilter('')}
      >
        <FilterField label={t('paymentTransactions.filters.other')}>
          <select
            value={(OTHER_STATUSES as string[]).includes(status) ? status : ''}
            onChange={(e) => setFilter(e.target.value as PaymentTransactionStatus | '')}
          >
            <option value="">—</option>
            {OTHER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`paymentTransactions.tabs.${s}`)}
              </option>
            ))}
          </select>
        </FilterField>
      </FilterBar>

      <div className={`${ui.card} ${ui.cardFlush}`}>
        {isLoading && (
          <div className={styles.skeletons} role="status" aria-label={t('paymentTransactions.loading')}>
            {[100, 100, 92, 96, 88].map((width, index) => (
              <div key={index} className={ui.skel} style={{ width: `${width}%` }} />
            ))}
          </div>
        )}

        {isError && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="alert" size={24} />
            </div>
            <h4>{t('paymentTransactions.error')}</h4>
          </div>
        )}

        {!isLoading && !isError && data?.content.length === 0 && (
          <div className={ui.emptyState}>
            <div className={ui.emptyIcon}>
              <Icon name="heart" size={24} />
            </div>
            <h4>{t('paymentTransactions.empty')}</h4>
            <p>{t('paymentTransactions.emptyHint')}</p>
            {hasFilters && (
              <button
                type="button"
                className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
                onClick={resetFilters}
              >
                {t('paymentTransactions.filters.reset')}
              </button>
            )}
          </div>
        )}

        {!isLoading && !isError && data && data.content.length > 0 && (
          <div className={ui.tableWrap}>
            <table className={ui.table}>
              <thead>
                <tr>
                  <th>{t('paymentTransactions.columns.reference')}</th>
                  <th>{t('paymentTransactions.columns.donor')}</th>
                  <th>{t('paymentTransactions.columns.envelope')}</th>
                  <th>{t('paymentTransactions.columns.channel')}</th>
                  <th>{t('paymentTransactions.columns.date')}</th>
                  <th>{t('paymentTransactions.columns.status')}</th>
                  <th className={ui.num}>{t('paymentTransactions.columns.amount')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.content.map((transaction) => (
                  <tr key={transaction.id}>
                    <td className={ui.cellSub}>{transaction.reference}</td>
                    <td>
                      <div className={ui.cellMain}>
                        {transaction.member
                          ? personLabel(transaction.member)
                          : transaction.anonymous
                            ? t('paymentTransactions.anonymousLabel')
                            : (transaction.donorName ?? '—')}
                      </div>
                      {transaction.donorContact && !transaction.anonymous && (
                        <div className={ui.cellSub}>{transaction.donorContact}</div>
                      )}
                    </td>
                    <td>
                      <span
                        className={`${ui.pill} ${transaction.kind === 'MONTHLY_CONTRIBUTION' ? ui.pillNavy : ui.pillGrey}`}
                      >
                        {t(`paymentTransactions.kind.${transaction.kind}`)}
                      </span>
                      {transaction.kind === 'MONTHLY_CONTRIBUTION' ? (
                        <>
                          <div className={ui.cellSub}>{monthsLabel(transaction.months)}</div>
                          {transaction.amountPerMonth !== null && (
                            <div className={ui.cellSub}>
                              {t('paymentTransactions.monthsCount', {
                                count: transaction.months.length,
                                amount: formatFcfa(transaction.amountPerMonth),
                              })}
                            </div>
                          )}
                          {transaction.alreadyPaidMonths.length > 0 && (
                            <span
                              className={`${ui.pill} ${ui.pillAmber}`}
                              title={t('paymentTransactions.alreadyPaidHint')}
                              style={{ marginTop: 4 }}
                            >
                              {t('paymentTransactions.alreadyPaid', {
                                months: monthsLabel(transaction.alreadyPaidMonths),
                              })}
                            </span>
                          )}
                        </>
                      ) : (
                        <div className={ui.cellSub}>
                          {transaction.project?.name ?? transaction.category?.name ?? '—'}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className={ui.cellMain}>{transaction.paymentChannel.label}</div>
                      {transaction.online && (
                        <div className={ui.cellSub}>
                          {t('paymentTransactions.viaPawaPay')}
                          {transaction.payerPhone ? ` · ${transaction.payerPhone}` : ''}
                        </div>
                      )}
                    </td>
                    <td className={ui.cellSub}>{formatDateTime(transaction.createdAt)}</td>
                    <td>
                      <span className={`${ui.pill} ${PILL_VARIANT[transaction.status]}`}>
                        {t(`paymentTransactions.status.${transaction.status}`)}
                      </span>
                      {transaction.needsReview && (
                        <span className={`${ui.pill} ${ui.pillAmber}`} style={{ marginLeft: 6 }}>
                          {t('paymentTransactions.needsReview')}
                        </span>
                      )}
                      {transaction.status === 'FAILED' && transaction.failureCode && (
                        <div className={ui.cellSub}>{transaction.failureCode}</div>
                      )}
                      {rowError?.id === transaction.id && <div className={ui.error}>{rowError.message}</div>}
                    </td>
                    <td className={`${ui.num} ${ui.cellMain}`}>{formatFcfa(transaction.amount)}</td>
                    <td>
                      {canManage && transaction.status === 'PROCESSING' && (
                        <div className={styles.rowActions}>
                          {transaction.needsReview && (
                            <IconButton
                              icon="x"
                              tone="danger"
                              label={t('paymentTransactions.abandon')}
                              onClick={() => setPendingCancel({ transaction })}
                            />
                          )}
                          <IconButton
                            icon="refresh"
                            label={t('paymentTransactions.recheck')}
                            disabled={recheckMutation.isPending}
                            onClick={() => void runRecheck(transaction)}
                          />
                        </div>
                      )}
                      {canManage && transaction.status === 'PENDING' && (
                        <div className={styles.rowActions}>
                          <IconButton
                            icon="x"
                            tone="danger"
                            label={t('paymentTransactions.cancel')}
                            onClick={() => setPendingCancel({ transaction })}
                          />
                          <IconButton
                            icon="check"
                            tone="primary"
                            label={t('paymentTransactions.confirm')}
                            onClick={() => setPendingConfirm({ transaction })}
                          />
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && data.totalPages > 1 && (
        <div className={styles.pagination}>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            disabled={page === 0 || isFetching}
            onClick={() => setPage((p) => p - 1)}
          >
            {t('paymentTransactions.pagination.previous')}
          </button>
          <span>
            {t('paymentTransactions.pagination.pageInfo', { page: page + 1, total: data.totalPages })}
          </span>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            disabled={page + 1 >= data.totalPages || isFetching}
            onClick={() => setPage((p) => p + 1)}
          >
            {t('paymentTransactions.pagination.next')}
          </button>
        </div>
      )}

      {pendingConfirm && (
        <div className={styles.overlay} onClick={closeConfirmDialog}>
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-donation-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <span className={`${styles.modalIcon} ${styles.iconNavy}`}>
                <Icon name="check" size={18} />
              </span>
              <h3 id="confirm-donation-title">{t('paymentTransactions.confirm')}</h3>
            </div>
            <div className={styles.modalBody}>
              <p>
                {pendingConfirm.transaction.kind === 'MONTHLY_CONTRIBUTION'
                  ? t('paymentTransactions.confirmHintMonthly', {
                      count: pendingConfirm.transaction.months.length,
                      amount: formatFcfa(pendingConfirm.transaction.amountPerMonth ?? 0),
                      member: personLabel(pendingConfirm.transaction.member),
                      months: monthsLabel(pendingConfirm.transaction.months),
                    })
                  : t('paymentTransactions.confirmHint')}
              </p>
              {pendingConfirm.transaction.alreadyPaidMonths.length > 0 && (
                <p className={ui.cellSub}>{t('paymentTransactions.alreadyPaidHint')}</p>
              )}
              <p className={ui.cellMain}>
                {formatFcfa(pendingConfirm.transaction.amount)} — {pendingConfirm.transaction.reference}
              </p>
              {actionError && <span className={ui.error}>{actionError}</span>}
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={closeConfirmDialog}>
                {t('paymentTransactions.back')}
              </button>
              <button
                type="button"
                className={`${ui.btn} ${ui.btnPrimary}`}
                disabled={confirmMutation.isPending}
                onClick={() => void runConfirm()}
              >
                {t('paymentTransactions.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingCancel && (
        <div className={styles.overlay} onClick={closeCancelDialog}>
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-donation-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className={styles.modalHead}>
              <span className={`${styles.modalIcon} ${styles.iconRed}`}>
                <Icon name="alert" size={18} />
              </span>
              <h3 id="cancel-donation-title">{t('paymentTransactions.cancelTitle')}</h3>
            </div>
            <div className={styles.modalBody}>
              <label className={ui.field}>
                {t('paymentTransactions.cancelReasonLabel')}
                <textarea
                  rows={2}
                  autoFocus
                  value={cancelReason}
                  placeholder={t('paymentTransactions.cancelReasonPlaceholder')}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
              </label>
              {actionError && <span className={ui.error}>{actionError}</span>}
            </div>
            <div className={styles.modalFoot}>
              <button type="button" className={`${ui.btn} ${ui.btnSecondary}`} onClick={closeCancelDialog}>
                {t('paymentTransactions.back')}
              </button>
              <button
                type="button"
                className={`${ui.btn} ${ui.btnDanger}`}
                disabled={!cancelReason.trim() || cancelMutation.isPending}
                onClick={() => void runCancel()}
              >
                {t('paymentTransactions.confirmCancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
