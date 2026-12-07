import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import ledger from '../../components/ledger/ledger.module.scss'
import { Icon } from '../../components/ui/Icon'
import { InfoTip } from '../../components/ui/InfoTip'
import ui from '../../components/ui/ui.module.scss'
import { useCashPositionQuery } from '../../features/reports/hooks'
import type { CashPositionRow } from '../../features/reports/types'
import { useMobileMoneyBalanceQuery } from '../../features/withdrawals/hooks'
import { formatAmountCell, formatDateTime, formatFcfa } from '../../lib/format'
import styles from './DashboardPage.module.scss'

/**
 * « Combien y a-t-il dans les caisses ? » : solde actuel de la caisse du MLA et de chaque collecte,
 * réparti entre l'argent passé en ligne (Mobile Money via la plateforme) et le circuit manuel
 * (espèces remises au trésorier, dépôts saisis à la main). Le solde réel du compte Mobile Money
 * (wallet-ledger) sert de contrôle de la colonne « En ligne ».
 */
export function CashPositionPanel() {
  const { t } = useTranslation()
  const { data, isLoading, isError } = useCashPositionQuery()

  return (
    <section className={styles.panel} aria-labelledby="cash-title">
      <div className={styles.panelHead}>
        <h2 id="cash-title">
          {t('dashboard.cash.title')}
          <InfoTip label={t('dashboard.cash.help')}>{t('dashboard.cash.helpText')}</InfoTip>
        </h2>
        {data && (
          <span className={styles.kNote}>
            {t('dashboard.cash.asOf', { date: formatDateTime(data.generatedAt) })}
          </span>
        )}
      </div>

      {isLoading && <div className={ui.skel} style={{ height: 160 }} />}
      {isError && (
        <div className={`${ui.banner} ${ui.bannerRed}`}>
          <Icon name="alert" size={16} />
          <div>{t('dashboard.cash.error')}</div>
        </div>
      )}

      {data && (
        <>
          <div className={styles.cashTotals}>
            <div>
              <span className={styles.kLabel}>{t('dashboard.cash.total')}</span>
              <strong className={styles.kMid}>{formatFcfa(data.totalBalance)}</strong>
            </div>
            <div>
              <span className={styles.kLabel}>{t('dashboard.cash.online')}</span>
              <strong className={styles.kMid}>{formatFcfa(data.totalOnline)}</strong>
            </div>
            <div>
              <span className={styles.kLabel}>{t('dashboard.cash.manual')}</span>
              <strong className={styles.kMid}>{formatFcfa(data.totalManual)}</strong>
            </div>
            {data.totalPendingOut > 0 && (
              <div>
                <span className={styles.kLabel}>{t('dashboard.cash.pending')}</span>
                <strong className={styles.kMid}>{formatFcfa(data.totalPendingOut)}</strong>
              </div>
            )}
          </div>

          <MobileMoneyCheck />

          <div className={ui.tableWrap}>
            <table className={`${ui.table} ${ledger.denseTable}`}>
              <thead>
                <tr>
                  <th>{t('dashboard.cash.envelope')}</th>
                  <th className={ui.num}>{t('dashboard.cash.online')}</th>
                  <th className={ui.num}>{t('dashboard.cash.manual')}</th>
                  <th className={ui.num}>{t('dashboard.cash.balance')}</th>
                  <th className={ui.num}>{t('dashboard.cash.pending')}</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <tr key={`${row.type}-${row.id}`}>
                    <td>
                      <EnvelopeName row={row} />
                    </td>
                    <td className={ui.num}>{formatAmountCell(row.online)}</td>
                    <td className={ui.num}>{formatAmountCell(row.manual)}</td>
                    <td className={`${ui.num} ${ui.cellMain}`}>{formatAmountCell(row.balance)}</td>
                    <td className={ui.num}>{row.pendingOut > 0 ? formatAmountCell(row.pendingOut) : '–'}</td>
                  </tr>
                ))}
                <tr className={ledger.totalRow}>
                  <td>{t('dashboard.cash.totalRow')}</td>
                  <td className={ui.num}>{formatAmountCell(data.totalOnline)}</td>
                  <td className={ui.num}>{formatAmountCell(data.totalManual)}</td>
                  <td className={ui.num}>{formatAmountCell(data.totalBalance)}</td>
                  <td className={ui.num}>
                    {data.totalPendingOut > 0 ? formatAmountCell(data.totalPendingOut) : '–'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className={ledger.note}>{t('dashboard.cash.note')}</p>
        </>
      )}
    </section>
  )
}

function EnvelopeName({ row }: { row: CashPositionRow }) {
  const { t } = useTranslation()
  const name =
    row.type === 'PROJECT' ? (
      <Link to={`/projects/${row.id}`}>{row.name}</Link>
    ) : (
      <span className={ui.cellMain}>{row.name}</span>
    )
  return (
    <>
      {name}
      {row.type === 'PROJECT' && row.status !== 'ACTIVE' && (
        <span className={`${ui.pill} ${ui.pillGrey}`} style={{ marginLeft: 8 }}>
          {t(`dashboard.cash.status.${row.status}`, { defaultValue: row.status })}
        </span>
      )}
    </>
  )
}

/** Solde réel du compte Mobile Money (wallet-ledger), comparé à la colonne « En ligne ». */
function MobileMoneyCheck() {
  const { t } = useTranslation()
  const { data } = useMobileMoneyBalanceQuery()
  if (!data?.enabled || !data.reachable || data.available === null) return null
  const settled = data.available + (data.reserved ?? 0)
  return (
    <div className={`${ui.banner} ${data.gap ? ui.bannerAmber : ui.bannerNavy}`}>
      <Icon name={data.gap ? 'alert' : 'check'} size={16} />
      <div>
        {t('dashboard.cash.momoBalance', { amount: formatFcfa(settled) })}
        {data.gap ? ` ${t('dashboard.cash.momoGap', { gap: formatFcfa(data.gap) })}` : ''}
      </div>
    </div>
  )
}
