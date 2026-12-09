import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { Icon } from '../../components/ui/Icon'
import ui from '../../components/ui/ui.module.scss'
import { useCashPositionQuery } from '../../features/reports/hooks'
import type { CashPositionRow } from '../../features/reports/types'
import { formatDateTime, formatFcfa } from '../../lib/format'
import styles from './DashboardPage.module.scss'

/**
 * « Combien reste-t-il ? » : un seul chiffre par caisse (caisse du MLA, collectes en cours, collectes
 * clôturées qui ont encore de l'argent). Un clic ouvre le détail : part arrivée en ligne, part
 * arrivée en direct, sorties validées pas encore payées, et le lien vers les dons de cette caisse.
 */
export function CashPositionPanel() {
  const { t } = useTranslation()
  const { data, isLoading, isError } = useCashPositionQuery()

  return (
    <section className={styles.panel} aria-labelledby="cash-title">
      <div className={styles.panelHead}>
        <h2 id="cash-title">{t('dashboard.cash.title')}</h2>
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
          <ul className={styles.boxes}>
            {data.rows.map((row) => (
              <li key={`${row.type}-${row.id}`}>
                <CashBox row={row} />
              </li>
            ))}
          </ul>
          <div className={styles.boxTotal}>
            <span>{t('dashboard.cash.total')}</span>
            <strong>{formatFcfa(data.totalBalance)}</strong>
          </div>
        </>
      )}
    </section>
  )
}

function CashBox({ row }: { row: CashPositionRow }) {
  const { t } = useTranslation()
  const donations =
    row.type === 'PROJECT' ? `/contributions?projectId=${row.id}` : `/contributions?categoryId=${row.id}`
  return (
    <div className={styles.box}>
      <div className={styles.boxHead}>
        <span className={styles.boxName}>
          {row.name}
          {row.type === 'PROJECT' && row.status !== 'ACTIVE' && (
            <span className={`${ui.pill} ${ui.pillGrey}`}>
              {t(`dashboard.cash.status.${row.status}`, { defaultValue: row.status })}
            </span>
          )}
        </span>
        <strong className={row.balance < 0 ? styles.boxNeg : undefined}>{formatFcfa(row.balance)}</strong>
      </div>
      {/* Détail visible d'emblée : d'où vient l'argent, et ce qui reste libre après les sorties validées. */}
      <dl className={styles.boxParts}>
        <div>
          <dt>{t('dashboard.cash.onlineShort')}</dt>
          <dd>{formatFcfa(row.online)}</dd>
        </div>
        <div>
          <dt>{t('dashboard.cash.manualShort')}</dt>
          <dd>{formatFcfa(row.manual)}</dd>
        </div>
        {row.pendingOut > 0 && (
          <>
            <div>
              <dt>{t('dashboard.cash.pendingShort')}</dt>
              <dd>− {formatFcfa(row.pendingOut)}</dd>
            </div>
            <div className={styles.boxFree}>
              <dt>{t('dashboard.cash.freeShort')}</dt>
              <dd>{formatFcfa(row.balance - row.pendingOut)}</dd>
            </div>
          </>
        )}
      </dl>
      <div className={styles.boxLinks}>
        <Link to={donations}>{t('dashboard.cash.seeDonations')} ›</Link>
        {row.type === 'PROJECT' && <Link to={`/projects/${row.id}`}>{t('dashboard.cash.seeProject')}</Link>}
      </div>
    </div>
  )
}
