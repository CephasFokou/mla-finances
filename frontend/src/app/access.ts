import { useAuthStore } from '../store/authStore'

/**
 * Qui voit quoi dans le back-office. Une section est visible (menu, route) dès que l'utilisateur a
 * AU MOINS UNE des permissions listées. VIEW_AUDIT_LOG donne une lecture seule des modules
 * financiers (rôle AUDITEUR) : les boutons d'action restent masqués faute de la permission de gestion.
 *
 * C'est un confort d'interface : la protection réelle reste @PreAuthorize côté backend (RG-18).
 */
export const SECTION_ACCESS = {
  dashboard: ['VIEW_DASHBOARD'],
  contributions: ['MANAGE_CONTRIBUTIONS', 'VIEW_AUDIT_LOG'],
  withdrawals: ['MANAGE_WITHDRAWALS', 'VALIDATE_WITHDRAWALS', 'VIEW_AUDIT_LOG'],
  projects: ['MANAGE_PROJECTS', 'VIEW_AUDIT_LOG'],
  members: ['MANAGE_CONTRIBUTIONS', 'SEND_REMINDERS', 'VIEW_AUDIT_LOG'],
  reminders: ['SEND_REMINDERS'],
  reports: ['VIEW_DASHBOARD', 'VIEW_AUDIT_LOG'],
  paymentTransactions: ['MANAGE_CONTRIBUTIONS', 'VIEW_AUDIT_LOG'],
  administration: ['MANAGE_USERS'],
  media: ['MANAGE_MEDIA'],
  // Compte membre : son historique seulement.
  myHistory: ['VIEW_OWN_HISTORY'],
} as const satisfies Record<string, readonly string[]>

export type Section = keyof typeof SECTION_ACCESS

/** Ordre du menu : sert aussi à choisir la page d'accueil de qui n'a pas le tableau de bord. */
export const SECTION_PATHS: { section: Section; to: string }[] = [
  { section: 'dashboard', to: '/' },
  { section: 'contributions', to: '/contributions' },
  { section: 'withdrawals', to: '/withdrawals' },
  { section: 'projects', to: '/projects' },
  { section: 'members', to: '/members' },
  { section: 'reminders', to: '/reminders' },
  { section: 'reports', to: '/reports' },
  { section: 'paymentTransactions', to: '/payment-transactions' },
  { section: 'administration', to: '/administration' },
  { section: 'media', to: '/media' },
  { section: 'myHistory', to: '/mon-espace' },
]

export function canAccess(permissions: readonly string[], section: Section): boolean {
  return SECTION_ACCESS[section].some((p) => permissions.includes(p))
}

function usePermissions(): string[] {
  return useAuthStore((state) => state.user?.permissions) ?? []
}

/** Vrai si l'utilisateur a au moins une des permissions de la section. */
export function useCanAccess(section: Section): boolean {
  return canAccess(usePermissions(), section)
}

/** Vrai si l'utilisateur a au moins une des permissions données. */
export function useHasAnyPermission(...permissions: string[]): boolean {
  const owned = usePermissions()
  return permissions.some((p) => owned.includes(p))
}

/** Première section accessible (page d'accueil de repli), ou null si aucune. */
export function useFirstAccessiblePath(): string | null {
  const permissions = usePermissions()
  return SECTION_PATHS.find(({ section }) => canAccess(permissions, section))?.to ?? null
}
