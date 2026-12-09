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
