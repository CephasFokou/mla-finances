import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

import { useCanAccess } from '../../app/access'
import { Icon, type IconName } from '../../components/ui/Icon'
import { useLedgerSummaryQuery } from '../../features/ledger/hooks'
import { paymentTransactionsApi } from '../../features/payment-transactions/api'
import { useReminderAttentionQuery } from '../../features/reminders/hooks'
import { useCashPositionQuery } from '../../features/reports/hooks'
import { withdrawalsApi } from '../../features/withdrawals/api'
import { formatPercent } from '../../lib/format'
import { useAuthStore, useHasPermission } from '../../store/authStore'
import styles from './DashboardPage.module.scss'

const CURRENT_YEAR = new Date().getFullYear()
const full = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })
const compact = new Intl.NumberFormat('fr-FR', { notation: 'compact', maximumFractionDigits: 1 })

/** Montant de tuile : en entier tant qu'il tient, sinon abrégé (« 12,3 M ») pour ne pas déborder. */
function tileAmount(value: number | undefined) {
  if (value === undefined) return undefined
  return Math.abs(value) >= 10_000_000 ? compact.format(value) : full.format(value)
}

interface Shortcut {
  to: string
  icon: IconName
  label: string
}

interface Tile {
  to: string
  icon: IconName
  tone: 'brand' | 'green' | 'amber' | 'blue' | 'red' | 'grey'
  label: string
  value?: string
  unit?: string
  hint?: ReactNode
  loading?: boolean
}

/**
 * Accueil : d'abord les raccourcis (saisir une entrée, une sortie…), puis une grille de tuiles qui
 * donnent chacune un chiffre clé et ouvrent le détail (caisses, activité de l'année, mouvements,
 * sorties à valider, relances, rapports). Tout tient sur un écran de téléphone, sans défiler.
 */
export function DashboardPage() {
  const { t } = useTranslation()
  const firstName = useAuthStore((state) => state.user?.fullName?.split(' ')[0])
  const canAddContribution = useHasPermission('MANAGE_CONTRIBUTIONS')
  const canAddExpense = useHasPermission('MANAGE_WITHDRAWALS')
  const canTransfer = useHasPermission('MANAGE_WITHDRAWALS', 'VALIDATE_WITHDRAWALS')
  const canAddProject = useHasPermission('MANAGE_PROJECTS')
  const seeWithdrawals = useCanAccess('withdrawals')
  const seeReminders = useCanAccess('reminders')
  const seeOnline = useCanAccess('paymentTransactions')
  const seeReports = useCanAccess('reports')
  const seeProjects = useCanAccess('projects')

  const summary = useLedgerSummaryQuery(CURRENT_YEAR)
  const cash = useCashPositionQuery()
  const pendingOut = useQuery({
    queryKey: ['withdrawals', { status: 'PENDING', size: 1 }],
    queryFn: () => withdrawalsApi.list({ status: 'PENDING', size: 1 }),
    enabled: seeWithdrawals,
  })
  const pendingOnline = useQuery({
    queryKey: ['payment-transactions', { status: 'PENDING', size: 1 }],
    queryFn: () => paymentTransactionsApi.list({ status: 'PENDING', size: 1 }),
    enabled: seeOnline,
  })
  const attention = useReminderAttentionQuery(seeReminders)

  const shortcuts: Shortcut[] = [
    canAddContribution && { to: '/contributions/new', icon: 'arrowDown', label: t('dashboard.shortcuts.in') },
    canAddExpense && { to: '/withdrawals/new', icon: 'arrowUp', label: t('dashboard.shortcuts.out') },
    canTransfer && { to: '/transfers/new', icon: 'swap', label: t('dashboard.shortcuts.transfer') },
    canAddProject && { to: '/projects/new', icon: 'folder', label: t('dashboard.shortcuts.collecte') },
  ].filter((s): s is Shortcut => !!s)

  const s = summary.data
  const tiles: Tile[] = [
    {
      to: '/accueil/caisses',
      icon: 'coins',
      tone: 'brand',
      label: t('dashboard.tiles.cash'),
      value: tileAmount(cash.data?.totalBalance),
      unit: 'FCFA',
      hint: cash.data
        ? t('dashboard.tiles.cashSplit', {
            online: tileAmount(cash.data.totalOnline),
            direct: tileAmount(cash.data.totalManual),
          })
        : undefined,
      loading: cash.isLoading,
    },
    {
      to: '/accueil/activite',
      icon: 'chart',
      tone: 'blue',
      label: t('dashboard.tiles.monthly', { year: CURRENT_YEAR }),
      value: tileAmount(s?.monthlyContributionsTotal),
      unit: 'FCFA',
      hint: s
        ? t('dashboard.tiles.share', { share: formatPercent(s.yearTotals.responsablesShare) })
        : undefined,
      loading: summary.isLoading,
    },
    ...(seeProjects
      ? [
          {
            to: '/projects',
            icon: 'folder',
            tone: 'green',
            label: t('dashboard.tiles.collections'),
            value: tileAmount(s?.openCollectionsBalance),
            unit: 'FCFA',
            hint: s ? t('dashboard.tiles.collectionsHint', { count: s.openCollectionsCount }) : undefined,
            loading: summary.isLoading,
          } satisfies Tile,
        ]
      : []),
    {
      to: '/accueil/mouvements',
      icon: 'swap',
      tone: 'grey',
      label: t('dashboard.tiles.movements'),
      hint: t('dashboard.tiles.movementsHint'),
    },
    ...(seeWithdrawals
      ? [
          {
            to: '/withdrawals',
            icon: 'clock',
            tone: pendingOut.data?.totalElements ? 'amber' : 'grey',
            label: t('dashboard.tiles.toApprove'),
            value: pendingOut.data ? String(pendingOut.data.totalElements) : undefined,
            hint: t('dashboard.tiles.toApproveHint'),
            loading: pendingOut.isLoading,
          } satisfies Tile,
        ]
      : []),
    ...(seeOnline
      ? [
          {
            to: '/payment-transactions',
            icon: 'heart',
            tone: pendingOnline.data?.totalElements ? 'amber' : 'grey',
            label: t('dashboard.tiles.online'),
            value: pendingOnline.data ? String(pendingOnline.data.totalElements) : undefined,
            hint: t('dashboard.tiles.onlineHint'),
            loading: pendingOnline.isLoading,
          } satisfies Tile,
        ]
      : []),
    ...(seeReminders
      ? [
          {
            to: '/reminders',
            icon: 'repeat',
            tone: attention.data?.count ? 'red' : 'grey',
            label: t('dashboard.tiles.reminders'),
            value: attention.data ? String(attention.data.count) : undefined,
            hint: t('dashboard.tiles.remindersHint'),
            loading: attention.isLoading,
          } satisfies Tile,
        ]
      : []),
    ...(seeReports
      ? [
          {
            to: '/reports',
            icon: 'file',
            tone: 'grey',
            label: t('dashboard.tiles.reports'),
            hint: t('dashboard.tiles.reportsHint'),
          } satisfies Tile,
        ]
      : []),
  ]

  return (
    <section className={styles.home}>
      <header className={styles.hello}>
        <h1>{firstName ? t('dashboard.hello', { name: firstName }) : t('dashboard.helloAnon')}</h1>
      </header>

      {shortcuts.length > 0 && (
        <nav className={styles.shortcuts} aria-label={t('dashboard.shortcuts.title')}>
          {shortcuts.map((sc) => (
            <Link key={sc.to} to={sc.to} className={styles.shortcut}>
              <span className={styles.shortcutIcon}>
                <Icon name={sc.icon} size={22} />
              </span>
              <span className={styles.shortcutLabel}>{sc.label}</span>
            </Link>
          ))}
        </nav>
      )}

      {summary.isError && (
        <p className={styles.homeError}>
          <Icon name="alert" size={15} /> {t('dashboard.error')}
        </p>
      )}

      <ul className={styles.tiles}>
        {tiles.map((tile) => (
          <li key={tile.to}>
            <Link to={tile.to} className={`${styles.tile} ${styles[`tone_${tile.tone}`]}`}>
              <span className={styles.tileIcon}>
                <Icon name={tile.icon} size={20} />
              </span>
              <span className={styles.tileLabel}>{tile.label}</span>
              {tile.loading ? (
                <span className={styles.tileSkel} aria-hidden="true" />
              ) : (
                tile.value !== undefined && (
                  <span className={styles.tileValue}>
                    {tile.value}
                    {tile.unit && <small> {tile.unit}</small>}
                  </span>
                )
              )}
              {tile.hint && <span className={styles.tileHint}>{tile.hint}</span>}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
