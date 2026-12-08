import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import ledger from '../../components/ledger/ledger.module.scss'
import ui from '../../components/ui/ui.module.scss'
import { useWithdrawalsQuery } from '../../features/withdrawals/hooks'
import { formatAmountCell, formatDate, personLabel } from '../../lib/format'
import styles from './DashboardPage.module.scss'

const SHOWN = 10

/** Historique des sorties d'argent effectuées, les plus récentes d'abord (toutes caisses confondues). */
export function WithdrawalHistoryPanel() {
  const { t } = useTranslation()
  const { data, isLoading } = useWithdrawalsQuery({
    status: 'PROCESSED',
    size: SHOWN,
    sort: 'operationDate,desc',
  })
  const rows = data?.content ?? []

  return (
    <section className={styles.panel} aria-labelledby="outs-title">
      <div className={styles.panelHead}>
        <h2 id="outs-title">{t('dashboard.outs.title')}</h2>
        <Link to="/withdrawals" className={styles.link}>
          {t('dashboard.outs.all', { count: data?.totalElements ?? 0 })}
        </Link>
      </div>
      {isLoading && <div className={ui.skel} style={{ height: 120 }} />}
      {!isLoading && rows.length === 0 && <p className={styles.kNote}>{t('dashboard.outs.empty')}</p>}
      {rows.length > 0 && (
        <div className={ui.tableWrap}>
          <table className={`${ui.table} ${ledger.denseTable} ${ui.stackTable}`}>
            <thead>
              <tr>
                <th>{t('dashboard.outs.date')}</th>
                <th>{t('dashboard.outs.from')}</th>
                <th>{t('dashboard.outs.reason')}</th>
                <th>{t('dashboard.outs.to')}</th>
                <th>{t('dashboard.outs.how')}</th>
                <th className={ui.num}>{t('dashboard.outs.amount')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((w) => (
                <tr key={w.id}>
                  <td data-label={t('dashboard.outs.date')}>
                    {formatDate(w.operationDate ?? w.requestedAt.slice(0, 10))}
                  </td>
                  <td data-label={t('dashboard.outs.from')}>{w.project?.name ?? w.category?.name ?? '–'}</td>
                  <td>
                    <Link to={`/withdrawals/${w.id}`}>{w.reason}</Link>
                  </td>
                  <td data-label={t('dashboard.outs.to')}>{personLabel(w.person)}</td>
                  <td data-label={t('dashboard.outs.how')}>
                    {w.payoutStatus === 'COMPLETED'
                      ? t('dashboard.outs.online')
                      : (w.paymentChannel?.label ?? t('dashboard.outs.manual'))}
                  </td>
                  <td className={`${ui.num} ${ui.cellMain}`} data-label={t('dashboard.outs.amount')}>
                    {formatAmountCell(w.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
