import { useTranslation } from 'react-i18next'

import { Icon, type IconName } from '../../components/ui/Icon'
import ui from '../../components/ui/ui.module.scss'
import { useMyShortcutsQuery } from '../../features/me/hooks'
import { formatFcfa, formatMonthKey } from '../../lib/format'
import styles from './MyHistoryPage.module.scss'

/** Liste courte de mois : « janvier, février, mars… » au-delà de trois. */
function monthList(months: string[]) {
  const names = months.map(formatMonthKey)
  return names.length > 3 ? `${names.slice(0, 3).join(', ')}…` : names.join(', ')
}

/**
 * Espace membre : raccourcis vers le site public de don (nouvel onglet). Les liens sont préparés par le serveur :
 * « Ma contribution mensuelle libre » ouvre la contribution mensuelle au nom du membre, mois en retard déjà cochés.
 */
export function MyShortcuts() {
  const { t } = useTranslation()
  const { data } = useMyShortcutsQuery()
  if (!data) return null

  const late = data.overdueCount > 0
  const mineHint = [
    late
      ? t('me.shortcuts.payMineLate', { count: data.overdueCount, months: monthList(data.payMineMonths) })
      : data.payMineMonths.length > 0
        ? t('me.shortcuts.payMineAhead', { months: monthList(data.payMineMonths) })
        : null,
    data.suggestedMonthly
      ? t('me.shortcuts.payMineAmount', { amount: formatFcfa(data.suggestedMonthly) })
      : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <>
      <section className={styles.shortcuts} aria-label={t('me.shortcuts.title')}>
        {data.payMineUrl && (
          <Shortcut
            href={data.payMineUrl}
            icon="coins"
            title={t('me.shortcuts.payMine')}
            hint={mineHint}
            primary
            warn={late}
          />
        )}
        {data.payForOtherUrl && (
          <Shortcut
            href={data.payForOtherUrl}
            icon="users"
            title={t('me.shortcuts.payOther')}
            hint={t('me.shortcuts.payOtherHint')}
          />
        )}
        <Shortcut
          href={data.siteUrl}
          icon="heart"
          title={t('me.shortcuts.site')}
          hint={t('me.shortcuts.siteHint')}
        />
      </section>

      <section className={`${ui.card} ${styles.block}`} aria-labelledby="me-collections">
        <h2 id="me-collections" className={styles.blockTitle}>
          {t('me.shortcuts.collectionsTitle')}
        </h2>
        {data.openCollections.length === 0 ? (
          <p className={styles.note}>{t('me.shortcuts.collectionsEmpty')}</p>
        ) : (
          <ul className={styles.entries}>
            {data.openCollections.map((c) => (
              <li key={c.id}>
                <div className={styles.entryMain}>
                  <span className={styles.entryWhat}>{c.name}</span>
                  <span className={styles.entrySub}>
                    {t('me.shortcuts.collected', {
                      amount: formatFcfa(c.collected),
                      count: c.contributionsCount,
                    })}
                  </span>
                </div>
                <a
                  className={`${ui.btn} ${ui.btnPrimary} ${ui.btnSm}`}
                  href={c.contributeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('me.shortcuts.newTab')}
                >
                  {t('me.shortcuts.give')}
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function Shortcut({
  href,
  icon,
  title,
  hint,
  primary,
  warn,
}: {
  href: string
  icon: IconName
  title: string
  hint: string
  primary?: boolean
  warn?: boolean
}) {
  const { t } = useTranslation()
  return (
    <a
      className={`${styles.shortcut} ${primary ? styles.shortcutPrimary : ''}`}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      title={t('me.shortcuts.newTab')}
    >
      <span className={styles.shortcutIcon}>
        <Icon name={icon} size={20} />
      </span>
      <span className={styles.shortcutText}>
        <strong>{title}</strong>
        {hint && <span className={warn ? styles.shortcutWarn : undefined}>{hint}</span>}
      </span>
      <Icon name="arrowUp" size={14} className={styles.shortcutGo} />
    </a>
  )
}
