import { useQuery } from '@tanstack/react-query'

import { meApi } from './api'

export function useMyHistoryQuery(year: number) {
  return useQuery({
    queryKey: ['me', 'history', year],
    queryFn: () => meApi.history(year),
    placeholderData: (previous) => previous,
  })
}
