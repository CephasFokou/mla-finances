import { useTranslation } from 'react-i18next'

import ui from '../../components/ui/ui.module.scss'
import { RecentMovements } from './ActivityPage'
import { CashPositionPanel } from './CashPositionPanel'
import styles from './DashboardPage.module.scss'
import { WithdrawalHistoryPanel } from './WithdrawalHistoryPanel'

/** Accueil > Caisses : combien reste-t-il dans chaque caisse, avec le détail au toucher. */
export function CashPage() {
  const { t } = useTranslation()
  return (
    <section className={styles.page}>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('dashboard.tiles.cash')}</h1>
        </div>
      </header>
      <CashPositionPanel />
    </section>
  )
}

/** Accueil > Mouvements : derniers mouvements, puis l'historique des sorties effectuées. */
export function MovementsPage() {
  const { t } = useTranslation()
  return (
    <section className={styles.page}>
      <header className={ui.pageHead}>
        <div>
          <h1>{t('dashboard.recent.title')}</h1>
        </div>
      </header>
      <RecentMovements />
      <WithdrawalHistoryPanel />
    </section>
  )
}
