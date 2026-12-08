import { useTranslation } from 'react-i18next'

import ui from '../../components/ui/ui.module.scss'
import { ActivitiesReportPanel } from './ActivitiesReportPanel'
import { AuditLogPanel } from './AuditLogPanel'
import { CalendarPanel } from './CalendarPanel'
import { CollectionsPanel } from './CollectionsPanel'
import { OverviewPanel } from './OverviewPanel'
import { ProjectMonthlyPanel } from './ProjectMonthlyPanel'
import styles from './ReportsPage.module.scss'
import { useHasPermission } from '../../store/authStore'
import { useTabParam } from '../../lib/useTabParam'

const TABS = ['calendar', 'collections', 'activities', 'overview', 'monthly', 'audit'] as const
type Tab = (typeof TABS)[number]

export function ReportsPage() {
  const { t } = useTranslation()
  const canSeeAudit = useHasPermission('VIEW_AUDIT_LOG')
  const [tab, setTab] = useTabParam<Tab>(TABS, 'collections')

  const tabs: { key: Tab; label: string }[] = [
    { key: 'collections', label: t('reports.tabs.collections') },
    { key: 'calendar', label: t('reports.tabs.calendar') },
    { key: 'activities', label: t('reports.tabs.activities') },
    { key: 'overview', label: t('reports.tabs.overview') },
    { key: 'monthly', label: t('reports.tabs.monthly') },
    ...(canSeeAudit ? [{ key: 'audit' as Tab, label: t('reports.tabs.audit') }] : []),
  ]

  return (
    <section>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('reports.title')}</h1>
        </div>
      </header>

      <div className={ui.seg} role="tablist" aria-label={t('reports.title')}>
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={tab === item.key}
            className={tab === item.key ? ui.segActive : undefined}
            onClick={() => setTab(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className={styles.tabPanel}>
        {tab === 'calendar' && <CalendarPanel />}
        {tab === 'collections' && <CollectionsPanel />}
        {tab === 'activities' && <ActivitiesReportPanel />}
        {tab === 'overview' && <OverviewPanel />}
        {tab === 'monthly' && <ProjectMonthlyPanel />}
        {tab === 'audit' && canSeeAudit && <AuditLogPanel />}
      </div>
    </section>
  )
}
