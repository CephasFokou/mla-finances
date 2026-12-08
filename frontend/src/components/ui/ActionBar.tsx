import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import styles from './ActionBar.module.scss'
import { Icon, type IconName } from './Icon'
import ui from './ui.module.scss'

export interface BarAction {
  key: string
  label: string
  icon: IconName
  onClick: () => void
  tone?: 'primary' | 'secondary' | 'danger'
  disabled?: boolean
}

const TONE = {
  primary: ui.btnPrimary,
  secondary: ui.btnSecondary,
  danger: ui.btnDanger,
}

/**
 * Actions d'une fiche. Ordinateur : boutons alignés dans l'en-tête. Téléphone et tablette : barre
 * fixe en bas (au-dessus des onglets) avec au plus 2 actions principales ; les autres passent
 * derrière « ⋯ », qui ouvre une feuille depuis le bas.
 */
export function ActionBar({ main, more = [] }: { main: BarAction[]; more?: BarAction[] }) {
  const { t } = useTranslation()
  const [sheetOpen, setSheetOpen] = useState(false)
  const visible = main.slice(0, 2)
  const overflow = [...main.slice(2), ...more]
  if (main.length + more.length === 0) return null

  const button = (a: BarAction, extra = '') => (
    <button
      key={a.key}
      type="button"
      className={`${ui.btn} ${TONE[a.tone ?? 'secondary']} ${extra}`}
      disabled={a.disabled}
      onClick={a.onClick}
    >
      <Icon name={a.icon} size={15} />
      {a.label}
    </button>
  )

  return (
    <>
      <div className={`${ui.actions} ${styles.inline}`}>
        {[...more, ...main].map((a) => button(a, ui.btnSm))}
      </div>

      <div className={styles.spacer} aria-hidden="true" />
      <div className={styles.bar}>
        {overflow.length > 0 && (
          <button
            type="button"
            className={styles.more}
            aria-label={t('actionBar.more')}
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen(true)}
          >
            <Icon name="dots" size={20} />
          </button>
        )}
        {visible.map((a) => button(a, styles.main))}
      </div>

      {sheetOpen && (
        <div className={styles.backdrop} onClick={() => setSheetOpen(false)}>
          <div
            className={styles.sheet}
            role="dialog"
            aria-label={t('actionBar.more')}
            onClick={(e) => e.stopPropagation()}
          >
            <span className={styles.grip} aria-hidden="true" />
            {overflow.map((a) => (
              <button
                key={a.key}
                type="button"
                className={`${styles.sheetItem} ${a.tone === 'danger' ? styles.sheetDanger : ''}`}
                disabled={a.disabled}
                onClick={() => {
                  setSheetOpen(false)
                  a.onClick()
                }}
              >
                <span className={styles.sheetIcon}>
                  <Icon name={a.icon} size={18} />
                </span>
                {a.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}
