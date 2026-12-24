// Loads the one record an edit page changes, ex: /staff/3. null means it isn't there
// (a 404, or a 400 for a bad id), so the page can say "not found" instead of an error.
// Pass null as the path when there is nothing to load (a create page).

import { ApiError, api } from '../api/client'
import { useApi } from './useApi'

export function useRecord<T>(path: string | null) {
  return useApi(
    async (signal) => {
      if (path === null) return null
      try {
        return (await api.get<{ data: T }>(path, { signal })).data
      } catch (error) {
        if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null
        throw error
      }
    },
    [path],
  )
}
