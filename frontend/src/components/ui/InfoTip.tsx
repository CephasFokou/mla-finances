import { useId, useState, type ReactNode } from 'react'

import styles from './InfoTip.module.scss'

/**
 * Petite bulle d'aide « ? » à côté d'un libellé : s'ouvre au survol, au focus clavier ou au toucher
 * (mobile), se ferme en sortant, en perdant le focus ou avec Échap. Le texte est relié au bouton par
 * aria-describedby pour les lecteurs d'écran.
 */
export function InfoTip({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  const [open, setOpen] = useState(false)

  return (
    <span className={styles.wrap} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        onClick={(e) => {
          e.preventDefault()
          setOpen((v) => !v)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false)
        }}
      >
        ?
      </button>
      <span id={id} role="tooltip" className={`${styles.bubble} ${open ? styles.open : ''}`}>
        {children}
      </span>
    </span>
  )
}
