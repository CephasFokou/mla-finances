import type { ReactNode } from 'react'
import { Navigate, Outlet } from 'react-router-dom'

import { useAuthStore } from '../store/authStore'
import { useCanAccess, useFirstAccessiblePath, type Section } from './access'

/**
 * RG-18 : protège tout l'arbre de routes back-office (monté au-dessus d'AppLayout dans
 * router.tsx). Distingue "jamais connecté" (-> /login) de "jeton rejeté par le backend" (voir
 * expireSession dans apiClient/authStore) -> /session-expired, pour un message plus clair qu'un
 * simple renvoi silencieux vers l'écran de connexion.
 */
export function RequireAuth() {
  const token = useAuthStore((state) => state.token)
  const sessionExpired = useAuthStore((state) => state.sessionExpired)

  if (!token) {
    return <Navigate to={sessionExpired ? '/session-expired' : '/login'} replace />
  }
  return <Outlet />
}

/**
 * Garde-fou côté client, en complément (jamais en remplacement) du @PreAuthorize systématique
 * côté backend, seul rempart réel (RG-18 : permissions toujours vérifiées côté serveur). Exige UNE
 * permission précise (pages de création, Administration → invitation).
 */
export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const permissions = useAuthStore((state) => state.user?.permissions ?? [])
  if (!permissions.includes(permission)) {
    return <Navigate to="/unauthorized" replace />
  }
  return <>{children}</>
}

/**
 * Protège une section du back-office selon SECTION_ACCESS (app/access.ts) : même règle que le menu,
 * pour qu'une URL tapée à la main ne contourne pas un menu masqué.
 */
export function RequireSection({ section, children }: { section: Section; children: ReactNode }) {
  const allowed = useCanAccess(section)
  const fallback = useFirstAccessiblePath()
  if (allowed) return <>{children}</>
  // Accueil sans le tableau de bord : on ouvre la première section autorisée.
  if (section === 'dashboard' && fallback && fallback !== '/') {
    return <Navigate to={fallback} replace />
  }
  return <Navigate to="/unauthorized" replace />
}
