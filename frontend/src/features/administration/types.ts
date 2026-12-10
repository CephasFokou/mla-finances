// Types calqués sur le contrat JSON du module Administration (UserController/RoleController).

/** Rôle des comptes membre (historique seulement) : il vient de la fiche du membre, jamais coché à la main. */
export const MEMBER_ROLE = 'MEMBRE'

export type UserAccountStatus = 'PENDING_INVITATION' | 'ACTIVE' | 'SUSPENDED'

export type Permission =
  | 'VIEW_DASHBOARD'
  | 'MANAGE_CONTRIBUTIONS'
  | 'MANAGE_PROJECTS'
  | 'MANAGE_WITHDRAWALS'
  | 'VALIDATE_WITHDRAWALS'
  | 'MANAGE_USERS'
  | 'MANAGE_MEDIA'
  | 'VIEW_AUDIT_LOG'
  | 'SEND_REMINDERS'

export interface RoleRef {
  id: number
  name: string
}

export interface RoleResponse {
  id: number
  name: string
  description: string | null
  permissions: Permission[]
}

export interface UserResponse {
  id: number
  email: string
  fullName: string
  status: UserAccountStatus
  roles: RoleRef[]
  invitationToken: string | null
  invitationExpiresAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

export interface UserInviteInput {
  email: string
  fullName: string
  roleIds: number[]
}

export interface UserRolesUpdateInput {
  roleIds: number[]
}

export interface RolePermissionsUpdateInput {
  permissions: Permission[]
}

/** Parcours « Contribution mensuelle » du site public : activé et montants suggérés par rôle (FCFA). */
export interface MonthlyContributionSettings {
  enabled: boolean
  responsableAmount: number
  memberAmount: number
  updatedAt: string | null
}

export type MonthlyContributionSettingsInput = Omit<MonthlyContributionSettings, 'updatedAt'>
