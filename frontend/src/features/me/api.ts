import { apiClient } from '../../lib/apiClient'
import type { MyHistory, MyShortcuts } from './types'

/** Espace membre : uniquement les données du compte connecté (le serveur ne prend aucun identifiant de membre). */
export const meApi = {
  history: (year: number) => apiClient.get<MyHistory>(`/me/history?year=${year}`),
  shortcuts: () => apiClient.get<MyShortcuts>('/me/shortcuts'),
  statement: (year: number) => apiClient.download(`/me/statement.pdf?year=${year}`),
}
