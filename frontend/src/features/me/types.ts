import type { MemberRole } from '../ledger/types'

export type MyMonthStatus = 'PAID' | 'UNPAID' | 'FUTURE'

export interface MyHistory {
  name: string
  memberRole: MemberRole | null
  year: number
  years: number[]
  suggestedMonthly: number | null
  months: { month: string; amount: number; status: MyMonthStatus }[]
  entries: {
    id: number
    date: string | null
    nature: string
    envelope: string | null
    periodMonth: string | null
    amount: number
    channel: string | null
  }[]
  monthlyTotal: number
  otherTotal: number
  total: number
}

/** Liens vers le site de don, préparés par le serveur (GET /me/shortcuts). */
export interface MyShortcuts {
  siteUrl: string
  /** null : contribution mensuelle en ligne désactivée, ou membre absent de la liste publique. */
  payMineUrl: string | null
  payMineMonths: string[]
  overdueCount: number
  suggestedMonthly: number | null
  payForOtherUrl: string | null
  openCollections: {
    id: number
    name: string
    collected: number
    contributionsCount: number
    contributeUrl: string
  }[]
}
