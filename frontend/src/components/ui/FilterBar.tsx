import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import styles from './FilterBar.module.scss'
import { Icon } from './Icon'

/**
 * Barre de filtres commune : le filtre principal (souvent une bascule) reste visible, les autres se
 * rangent derrière un bouton « Filtres (n) » qui ouvre un panneau. Même allure sur ordinateur et
 * téléphone (sur téléphone, les filtres du panneau passent en colonne).
 */
export function FilterBar({
  primary,
  activeCount,
  onReset,
  children,
}: {
  primary?: ReactNode
  /** Nombre de filtres actifs dans le panneau (affiché sur le bouton). */
  activeCount: number
  onReset?: () => void
  children?: ReactNode
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <div className={styles.wrap}>
      <div className={styles.bar}>
        {/* Les onglets défilent de côté s'ils ne tiennent pas : jamais sur deux lignes. */}
        {primary && <div className={styles.primary}>{primary}</div>}
        {children && (
          <button
            type="button"
            className={`${styles.toggle} ${open || activeCount > 0 ? styles.toggleOn : ''}`}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name="filter" size={14} />
            {activeCount > 0 ? t('filterBar.toggleCount', { count: activeCount }) : t('filterBar.toggle')}
          </button>
        )}
      </div>
      {open && children && (
        <div className={styles.panel}>
          {children}
          {onReset && activeCount > 0 && (
            <button type="button" className={styles.reset} onClick={onReset}>
              {t('filterBar.reset')}
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/** Un filtre du panneau : libellé au-dessus, contrôle pleine largeur. */
export function FilterField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className={styles.field}>
      <span>{label}</span>
      {children}
    </label>
  )
}

/** Bascule « pastilles » pour le filtre principal (ex. Tout / En ligne / En direct). */
export function FilterTabs<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          type="button"
          aria-pressed={value === o.value}
          className={value === o.value ? styles.tabOn : undefined}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
