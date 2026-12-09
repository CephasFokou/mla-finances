import { useIsFetching } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'

import { canAccess, type Section } from '../../app/access'
import { useReminderAttentionQuery } from '../../features/reminders/hooks'
import { useAuthStore } from '../../store/authStore'
import { IccLogo } from '../brand/IccLogo'
import { Icon, type IconName } from '../ui/Icon'
import styles from './AppLayout.module.scss'
import { LoadingBar } from './LoadingBar'

interface NavItem {
  section: Section
  to: string
  label: string
  icon: IconName
}

/**
 * Coquille du back-office. Ordinateur : barre latérale + barre supérieure. Téléphone et tablette
 * (≤ 1024 px) : allure d'application native, avec une barre du haut (flèche retour sur les pages
 * de détail), une barre d'onglets en bas (4 sections + « Plus »), une feuille « Plus » pour le reste
 * et un bouton « + » flottant sur les listes.
 */
export function AppLayout() {
  const { t } = useTranslation()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // La feuille « Plus » est liée à la page où on l'a ouverte : changer de page la ferme.
  const [moreOpenOn, setMoreOpenOn] = useState<string | null>(null)
  const moreOpen = moreOpenOn === pathname
  const setMoreOpen = (open: boolean) => setMoreOpenOn(open ? pathname : null)
  // Même principe pour la feuille des raccourcis (bouton « + » des pages sans liste propre).
  const [actionsOpenOn, setActionsOpenOn] = useState<string | null>(null)
  const actionsOpen = actionsOpenOn === pathname
  const currentUser = useAuthStore((state) => state.user)
  const logout = useAuthStore((state) => state.logout)
  const permissions = currentUser?.permissions ?? []
  const canRemind = canAccess(permissions, 'reminders')
  const { data: attention } = useReminderAttentionQuery(canRemind)
  const attentionCount = attention?.count ?? 0

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  // Seuls les menus autorisés par les permissions de l'utilisateur sont affichés (app/access.ts).
  const allNavItems: NavItem[] = [
    { section: 'dashboard', to: '/', label: t('nav.dashboard'), icon: 'grid' },
    { section: 'contributions', to: '/contributions', label: t('nav.contributions'), icon: 'coins' },
    { section: 'withdrawals', to: '/withdrawals', label: t('nav.withdrawals'), icon: 'out' },
    { section: 'projects', to: '/projects', label: t('nav.projects'), icon: 'folder' },
    { section: 'members', to: '/members', label: t('nav.members'), icon: 'users' },
    { section: 'reminders', to: '/reminders', label: t('nav.reminders'), icon: 'repeat' },
    { section: 'reports', to: '/reports', label: t('nav.reports'), icon: 'file' },
    {
      section: 'paymentTransactions',
      to: '/payment-transactions',
      label: t('nav.paymentTransactions'),
      icon: 'heart',
    },
    { section: 'administration', to: '/administration', label: t('nav.administration'), icon: 'gear' },
    { section: 'media', to: '/media', label: t('nav.media'), icon: 'image' },
    { section: 'myHistory', to: '/mon-espace', label: t('nav.myHistory'), icon: 'file' },
  ]
  const navItems = allNavItems.filter((item) => canAccess(permissions, item.section))

  // Le titre de la barre supérieure suit la section courante (la plus longue correspondance).
  const current = [...navItems]
    .reverse()
    .find((item) =>
      item.to === '/' ? pathname === '/' || pathname.startsWith('/accueil/') : pathname.startsWith(item.to),
    )
  const currentLabel = current?.label ?? t('nav.dashboard')
  // Page de détail ou formulaire : on affiche une flèche retour à la place du titre seul.
  const isDeep = !!current && pathname !== current.to

  const tabItems = navItems.filter((item) => TAB_PATHS.includes(item.to))
  const moreItems = navItems.filter((item) => !TAB_PATHS.includes(item.to))
  const moreActive = moreItems.some((item) => pathname.startsWith(item.to))
  const fab = FAB.find((f) => f.list === pathname && permissions.includes(f.permission))
  // Formulaire (création / modification) : écran de saisie plein écran sur téléphone, sans la barre
  // d'onglets ; la barre d'étapes ou d'enregistrement se pose tout en bas.
  const isForm = /\/(new|edit)$/.test(pathname)
  // Raccourcis de saisie, proposés partout (sauf l'accueil qui les affiche déjà en grand).
  const shortcuts = SHORTCUTS.filter((s) => s.permissions.some((p) => permissions.includes(p)))
  const showActions = !fab && !isDeep && !isForm && pathname !== '/' && shortcuts.length > 0

  return (
    <div
      className={`${styles.shell} ${isForm ? styles.formMode : ''} ${isDeep ? '' : styles.topLevel} ${fab || showActions ? styles.withFab : ''}`}
      onFocus={keepFieldVisible}
    >
      <LoadingBar />
      <PageLoader />
      <aside className={styles.sidebar}>
        <div className={styles.brand}>
          <div className={styles.crest}>
            <IccLogo letterColor="#FFFFFF" />
          </div>
          <div>
            <b>{t('app.name')}</b>
            <span>{t('app.church')}</span>
          </div>
        </div>
        <nav className={styles.nav}>
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) => (isActive ? `${styles.navLink} ${styles.active}` : styles.navLink)}
            >
              <Icon name={item.icon} size={17} />
              {item.label}
              {item.to === '/reminders' && attentionCount > 0 && (
                <span
                  className={styles.navBadge}
                  aria-label={t('nav.remindersToRead', { count: attentionCount })}
                >
                  {attentionCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className={styles.main}>
        <header className={styles.topbar}>
          {isDeep && (
            <button
              type="button"
              className={styles.back}
              aria-label={t('nav.back')}
              onClick={() => navigate(current.to)}
            >
              <Icon name="arrowLeft" size={20} />
            </button>
          )}
          <h2 className={styles.title}>{currentLabel}</h2>
          <div className={styles.account}>
            {currentUser && <span className={styles.accountName}>{currentUser.fullName}</span>}
            <button type="button" className={styles.logout} onClick={handleLogout}>
              <Icon name="out" size={15} />
              <span>{t('nav.logout')}</span>
            </button>
          </div>
        </header>
        <main className={styles.content}>
          {/* Clé = adresse : chaque nouvelle page arrive en fondu. */}
          <div key={pathname} className={styles.page}>
            <Outlet />
          </div>
        </main>
      </div>

      {fab && (
        <Link to={fab.to} className={styles.fab} aria-label={t(fab.label)}>
          <Icon name="plus" size={26} strokeWidth={2.4} />
        </Link>
      )}

      {showActions && (
        <button
          type="button"
          className={styles.fab}
          aria-label={t('dashboard.shortcuts.title')}
          aria-expanded={actionsOpen}
          onClick={() => setActionsOpenOn(actionsOpen ? null : pathname)}
        >
          <Icon name="plus" size={26} strokeWidth={2.4} />
        </button>
      )}

      {actionsOpen && (
        <div className={styles.sheetBackdrop} onClick={() => setActionsOpenOn(null)}>
          <div
            className={styles.sheet}
            role="dialog"
            aria-label={t('dashboard.shortcuts.title')}
            onClick={(e) => e.stopPropagation()}
          >
            <span className={styles.sheetGrip} aria-hidden="true" />
            <p className={styles.sheetUser}>{t('dashboard.shortcuts.title')}</p>
            <ul className={styles.sheetList}>
              {shortcuts.map((s) => (
                <li key={s.to}>
                  <Link to={s.to} className={styles.sheetItem}>
                    <span className={styles.sheetIcon}>
                      <Icon name={s.icon} size={20} />
                    </span>
                    {t(s.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <nav className={styles.tabbar} aria-label={t('nav.main')}>
        {tabItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) => (isActive ? `${styles.tab} ${styles.tabOn}` : styles.tab)}
          >
            <Icon name={item.icon} size={22} />
            <span>{t(`nav.short.${item.section}`, { defaultValue: item.label })}</span>
          </NavLink>
        ))}
        {/* Toujours présent : la feuille « Plus » porte aussi la déconnexion (compte membre compris). */}
        <button
          type="button"
          className={moreActive || moreOpen ? `${styles.tab} ${styles.tabOn}` : styles.tab}
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          <Icon name="menu" size={22} />
          <span>{t('nav.short.more')}</span>
          {attentionCount > 0 && <i className={styles.tabBadge}>{attentionCount}</i>}
        </button>
      </nav>

      {moreOpen && (
        <div className={styles.sheetBackdrop} onClick={() => setMoreOpen(false)}>
          <div
            className={styles.sheet}
            role="dialog"
            aria-label={t('nav.short.more')}
            onClick={(e) => e.stopPropagation()}
          >
            <span className={styles.sheetGrip} aria-hidden="true" />
            {currentUser && <p className={styles.sheetUser}>{currentUser.fullName}</p>}
            <ul className={styles.sheetList}>
              {moreItems.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} className={styles.sheetItem}>
                    <span className={styles.sheetIcon}>
                      <Icon name={item.icon} size={20} />
                    </span>
                    {item.label}
                    {item.to === '/reminders' && attentionCount > 0 && (
                      <span className={styles.navBadge}>{attentionCount}</span>
                    )}
                  </NavLink>
                </li>
              ))}
              <li>
                <button type="button" className={styles.sheetItem} onClick={handleLogout}>
                  <span className={styles.sheetIcon}>
                    <Icon name="out" size={20} />
                  </span>
                  {t('nav.logout')}
                </button>
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Téléphone : quand on touche un champ, le clavier couvre le bas de l'écran. On ramène le champ au
 * milieu de la zone visible une fois le clavier ouvert.
 */
function keepFieldVisible(event: React.FocusEvent) {
  const el = event.target as HTMLElement
  if (!window.matchMedia('(max-width: 1024px)').matches) return
  if (!el.matches('input:not([type=checkbox]):not([type=radio]), select, textarea')) return
  window.setTimeout(() => el.scrollIntoView({ block: 'center', behavior: 'smooth' }), 300)
}

/**
 * Rond de chargement au centre de l'écran tant qu'une page attend ses premières données (rien à
 * afficher encore). Les rafraîchissements suivants n'utilisent que la fine barre du haut.
 */
function PageLoader() {
  const { t } = useTranslation()
  const waiting = useIsFetching({ predicate: (q) => q.state.data === undefined }) > 0
  if (!waiting) return null
  return (
    <div className={styles.loader} role="status" aria-label={t('app.loading')}>
      <span />
    </div>
  )
}

/** Raccourcis de saisie (feuille du bouton « + » sur les pages sans liste propre). */
const SHORTCUTS: { to: string; icon: IconName; label: string; permissions: string[] }[] = [
  {
    to: '/contributions/new',
    icon: 'arrowDown',
    label: 'contributions.new',
    permissions: ['MANAGE_CONTRIBUTIONS'],
  },
  { to: '/withdrawals/new', icon: 'arrowUp', label: 'withdrawals.new', permissions: ['MANAGE_WITHDRAWALS'] },
  {
    to: '/transfers/new',
    icon: 'swap',
    label: 'transfers.new',
    permissions: ['MANAGE_WITHDRAWALS', 'VALIDATE_WITHDRAWALS'],
  },
  { to: '/projects/new', icon: 'folder', label: 'projects.new', permissions: ['MANAGE_PROJECTS'] },
]

/** Sections de la barre d'onglets (téléphone) ; les autres vont dans « Plus ». */
const TAB_PATHS = ['/', '/contributions', '/withdrawals', '/projects', '/mon-espace']

/** Bouton « + » flottant : sur quelle liste, vers quel formulaire, avec quelle permission. */
const FAB = [
  {
    list: '/contributions',
    to: '/contributions/new',
    permission: 'MANAGE_CONTRIBUTIONS',
    label: 'contributions.new',
  },
  {
    list: '/withdrawals',
    to: '/withdrawals/new',
    permission: 'MANAGE_WITHDRAWALS',
    label: 'withdrawals.new',
  },
  { list: '/projects', to: '/projects/new', permission: 'MANAGE_PROJECTS', label: 'projects.new' },
]
