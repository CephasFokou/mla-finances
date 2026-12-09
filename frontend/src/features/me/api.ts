import { apiClient } from '../../lib/apiClient'
import type { MyHistory } from './types'

/** Espace membre : uniquement les données du compte connecté (le serveur ne prend aucun identifiant de membre). */
export const meApi = {
  history: (year: number) => apiClient.get<MyHistory>(`/me/history?year=${year}`),
  statement: (year: number) => apiClient.download(`/me/statement.pdf?year=${year}`),
}
