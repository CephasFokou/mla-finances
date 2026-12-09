import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Icon } from '../../components/ui/Icon'
import { Stat, StatGrid } from '../../components/ui/Stat'
import ui from '../../components/ui/ui.module.scss'
import { meApi } from '../../features/me/api'
import { useMyHistoryQuery } from '../../features/me/hooks'
import { downloadBlob } from '../../lib/download'
import { formatDate, formatFcfa, formatMonthKey, formatMonthKeyWithYear } from '../../lib/format'
import styles from './MyHistoryPage.module.scss'
import { MyShortcuts } from './MyShortcuts'

const CURRENT_YEAR = new Date().getFullYear()
const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/**
 * Espace membre : l'année du membre connecté, mois par mois, le détail de ses versements et son relevé PDF.
 * Rien d'autre n'est visible pour ce profil (le serveur refuse toute autre lecture).
 */
export function MyHistoryPage() {
  const { t } = useTranslation()
  const [year, setYear] = useState(CURRENT_YEAR)
  const { data, isLoading, isError } = useMyHistoryQuery(year)
  const [downloading, setDownloading] = useState(false)
  const [downloadError, setDownloadError] = useState(false)

  const download = async () => {
    setDownloading(true)
    setDownloadError(false)
    try {
      const { blob, filename } = await meApi.statement(year)
      downloadBlob(filename ?? `releve-mla-${year}.pdf`, blob)
    } catch {
      setDownloadError(true)
    } finally {
      setDownloading(false)
    }
  }

  return (
    <section>
      <header className={ui.pageHead}>
        <div>
          <h1>{data ? t('me.hello', { name: data.name }) : t('me.title')}</h1>
          <p>{t('me.subtitle')}</p>
        </div>
        <div className={ui.actions}>
          <select
            className={styles.year}
            value={year}
            aria-label={t('me.year')}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {(data?.years ?? [CURRENT_YEAR]).map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            type="button"
            className={`${ui.btn} ${ui.btnSecondary} ${ui.btnSm}`}
            onClick={() => void download()}
            disabled={downloading || !data}
          >
            <Icon name="download" size={14} />
            {t('me.statement')}
          </button>
        </div>
      </header>

      {downloadError && (
        <div
          className={`${ui.banner} ${ui.bannerRed}`}
          role="alert"
          style={{ marginBottom: 'var(--space-4)' }}
        >
          <Icon name="alert" size={16} />
          <div>{t('me.statementError')}</div>
        </div>
      )}
      {isError && (
        <div className={`${ui.banner} ${ui.bannerRed}`} role="alert">
          <Icon name="alert" size={16} />
          <div>{t('me.error')}</div>
        </div>
      )}
      <MyShortcuts />
      {isLoading && <div className={ui.skel} style={{ height: 240 }} />}

      {data && (
        <>
          <StatGrid lead>
            <Stat label={t('me.total', { year: data.year })} value={data.total} unit="FCFA" tone="brand" />
            <Stat label={t('me.monthlyTotal')} value={data.monthlyTotal} unit="FCFA" />
            <Stat label={t('me.otherTotal')} value={data.otherTotal} unit="FCFA" />
          </StatGrid>

          <section className={`${ui.card} ${styles.block}`} aria-labelledby="me-months">
            <h2 id="me-months" className={styles.blockTitle}>
              {t('me.monthsTitle')}
            </h2>
            <ul className={styles.months}>
              {data.months.map((m) => (
                <li key={m.month} className={styles[`m_${m.status}`]}>
                  <span className={styles.monthName}>{formatMonthKey(m.month)}</span>
                  <strong>
                    {m.status === 'PAID'
                      ? amount.format(m.amount)
                      : m.status === 'UNPAID'
                        ? t('me.unpaid')
                        : '—'}
                  </strong>
                </li>
              ))}
            </ul>
            {data.suggestedMonthly !== null && (
              <p className={styles.note}>
                {t('me.suggested', { amount: formatFcfa(data.suggestedMonthly) })}
              </p>
            )}
          </section>

          <section className={`${ui.card} ${styles.block}`} aria-labelledby="me-entries">
            <h2 id="me-entries" className={styles.blockTitle}>
              {t('me.entriesTitle')}
            </h2>
            {data.entries.length === 0 ? (
              <p className={styles.note}>{t('me.empty', { year: data.year })}</p>
            ) : (
              <ul className={styles.entries}>
                {data.entries.map((e) => (
                  <li key={e.id}>
                    <div className={styles.entryMain}>
                      <span className={styles.entryWhat}>
                        {e.nature}
                        {e.periodMonth && ` · ${formatMonthKeyWithYear(e.periodMonth)}`}
                      </span>
                      <span className={styles.entrySub}>
                        {[e.date ? formatDate(e.date) : null, e.envelope, e.channel]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                    <strong className={e.amount < 0 ? styles.negative : undefined}>
                      {formatFcfa(e.amount)}
                    </strong>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </section>
  )
}
