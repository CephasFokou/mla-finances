import type { ButtonHTMLAttributes } from 'react'

import { Icon, type IconName } from './Icon'
import styles from './IconButton.module.scss'

/**
 * Action de ligne en icône seule : le libellé sert de bulle (title) et de nom pour les lecteurs
 * d'écran. `tone` colore l'action (danger = rouge, primary = violet plein).
 */
export function IconButton({
  icon,
  label,
  tone = 'default',
  className,
  ...rest
}: { icon: IconName; label: string; tone?: 'default' | 'danger' | 'primary' | 'success' } & Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`${styles.btn} ${styles[tone]} ${className ?? ''}`}
      {...rest}
    >
      <Icon name={icon} size={16} />
    </button>
  )
}
