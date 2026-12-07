// Types calqués sur le contrat JSON du module Rapports (backend ReportsController).

export interface ReportsOverview {
  globalBalance: number
  mobilizedThisMonth: number
  disbursedThisMonth: number
  pendingWithdrawalsCount: number
  generatedAt: string
}

export interface MonthlyAmount {
  month: string
  contributions: number
  withdrawals: number
}

export interface RefOption {
  id: number
  name: string
}

export interface ProjectMonthlyReport {
  project: RefOption | null
  months: MonthlyAmount[]
}

export type AuditEntityType = 'CONTRIBUTION' | 'WITHDRAWAL' | 'PROJECT' | 'CATEGORY'

export type AuditAction =
  'CREATE' | 'APPROVE' | 'REJECT' | 'CANCEL' | 'PROCESS' | 'ACTIVATE' | 'COMPLETE' | 'ARCHIVE' | 'DEACTIVATE'

export interface AuditLogEntry {
  id: number
  entityType: AuditEntityType
  entityId: number
  action: AuditAction
  actorName: string | null
  summary: string
  occurredAt: string
}

export interface PageResponse<T> {
  content: T[]
  totalElements: number
  totalPages: number
  number: number
  size: number
}

export interface AuditLogFilters {
  entityType?: AuditEntityType
  action?: AuditAction
  dateFrom?: string
  dateTo?: string
  page?: number
  size?: number
  sort?: string
}

/** « Combien y a-t-il dans les caisses ? » : solde de chaque enveloppe, en ligne et en manuel. */
export interface CashPositionRow {
  type: 'CATEGORY' | 'PROJECT'
  id: number
  name: string
  /** ACTIVE / INACTIVE pour une caisse ; statut du projet pour une collecte. */
  status: string
  mainFund: boolean
  /** Argent passé par le circuit en ligne (Mobile Money via la plateforme). */
  online: number
  /** Espèces et autres dépôts saisis à la main, solde d'ouverture compris. */
  manual: number
  balance: number
  /** Sorties demandées ou validées, pas encore faites. */
  pendingOut: number
}

export interface CashPosition {
  rows: CashPositionRow[]
  totalOnline: number
  totalManual: number
  totalBalance: number
  totalPendingOut: number
  generatedAt: string
}
