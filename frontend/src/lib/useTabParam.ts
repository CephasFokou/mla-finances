import { useSearchParams } from 'react-router-dom'

/**
 * Onglet courant gardé dans l'adresse (?onglet=…) : il survit au rechargement, au bouton Retour
 * du téléphone et à un lien partagé. Une valeur inconnue retombe sur l'onglet par défaut.
 */
export function useTabParam<T extends string>(allowed: readonly T[], fallback: T): [T, (tab: T) => void] {
  const [params, setParams] = useSearchParams()
  const raw = params.get('onglet')
  const tab = allowed.includes(raw as T) ? (raw as T) : fallback
  const setTab = (next: T) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev)
        if (next === fallback) p.delete('onglet')
        else p.set('onglet', next)
        return p
      },
      { replace: true },
    )
  return [tab, setTab]
}
