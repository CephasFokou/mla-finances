import type { ReactNode } from 'react'

import styles from './Stat.module.scss'

const amount = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

interface StatGridProps {
  children: ReactNode
  /** Le premier bloc prend toute la largeur sur téléphone (le total), les autres se partagent la ligne. */
  lead?: boolean
  /** Quatre petits blocs sur une ligne, même sur téléphone (compteurs). */
  compact?: boolean
}

/** Rangée de blocs chiffrés de même hauteur. */
export function StatGrid({ children, lead, compact }: StatGridProps) {
  return (
    <div className={`${styles.grid} ${lead ? styles.lead : ''} ${compact ? styles.compact : ''}`}>
      {children}
    </div>
  )
}

interface StatProps {
  label: string
  /** Nombre : affiché en montant (« 1 903 224 ») ; texte : tel quel. */
  value: number | string
  /** « FCFA » pour un montant ; rien pour un compteur. */
  unit?: string
  /** Petite ligne sous le chiffre (nombre d'entrées, précision…). */
  sub?: ReactNode
  tone?: 'brand' | 'green' | 'red' | 'amber'
}

/**
 * Un bloc chiffré : libellé court, chiffre sur une seule ligne dont la taille suit la largeur du
 * bloc (il ne déborde ni ne passe à la ligne), unité en petit, ligne de détail facultative.
 */
export function Stat({ label, value, unit, sub, tone }: StatProps) {
  return (
    <div className={`${styles.stat} ${tone ? styles[tone] : ''}`}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>
        {typeof value === 'number' ? amount.format(value) : value}
        {unit && <small>{unit}</small>}
      </span>
      {sub !== undefined && <span className={styles.sub}>{sub}</span>}
    </div>
  )
}
