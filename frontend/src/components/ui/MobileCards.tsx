import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { Icon, type IconName } from './Icon'
import styles from './MobileCards.module.scss'

export interface MobileCard {
  key: string | number
  to: string
  icon?: IconName
  tone?: 'in' | 'out' | 'neutral'
  title: ReactNode
  subtitle?: ReactNode
  amount?: ReactNode
  badge?: ReactNode
}

/**
 * Liste en cartes pour le téléphone (≤ 640 px) : la carte entière est cliquable, le montant en
 * évidence à droite. Sur un écran plus large, elle est masquée et le tableau prend le relais
 * (le tableau reçoit `ui.phoneHidden`).
 */
export function MobileCards({ items }: { items: MobileCard[] }) {
  return (
    <ul className={styles.list}>
      {items.map((item) => (
        <li key={item.key}>
          <Link to={item.to} className={styles.card}>
            {item.icon && (
              <span className={`${styles.icon} ${styles[item.tone ?? 'neutral']}`}>
                <Icon name={item.icon} size={18} />
              </span>
            )}
            <span className={styles.body}>
              <span className={styles.title}>{item.title}</span>
              {item.subtitle && <span className={styles.subtitle}>{item.subtitle}</span>}
              {item.badge && <span className={styles.badge}>{item.badge}</span>}
            </span>
            {item.amount !== undefined && <span className={styles.amount}>{item.amount}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
