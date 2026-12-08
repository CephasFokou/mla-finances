import { useIsFetching, useIsMutating } from '@tanstack/react-query'

import styles from './LoadingBar.module.scss'

/**
 * Fine barre animée en haut de l'écran tant qu'un chargement ou un enregistrement est en cours
 * (toutes les requêtes TanStack Query). Elle n'apparaît qu'après un court délai (CSS) pour ne pas
 * clignoter sur les réponses instantanées.
 */
export function LoadingBar() {
  const busy = useIsFetching() + useIsMutating() > 0
  return (
    <div className={`${styles.bar} ${busy ? styles.on : ''}`} role="progressbar" aria-hidden={!busy}>
      <span />
    </div>
  )
}
