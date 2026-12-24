// Loads data for a page and keeps the three states every page shows: loading, error, data.
// Usage: const companies = useApi((signal) => api.get<{ data: Company[] }>('/companies', { signal }), [])
// Put every value the request uses (ids, filters) in the second argument, like useEffect.

import { useCallback, useEffect, useEffectEvent, useState, type DependencyList } from 'react'
import { errorMessage } from '../api/client'

export interface ApiState<T> {
  // Keeps the last data while a new filter loads, so the page doesn't flash empty
  data: T | undefined
  error: string | null
  loading: boolean
  // Loads again, ex: after saving, or from the "Try again" button
  reload: () => void
}

interface Result<T> {
  key: string
  data?: T
  error: string | null
}

export function useApi<T>(
  load: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList,
): ApiState<T> {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<Result<T>>({ key: '', error: null })

  // Which request the page wants now; when the answer is for another one, it is still loading
  const key = JSON.stringify([...deps, attempt])
  const runLoad = useEffectEvent(load)

  useEffect(() => {
    const controller = new AbortController()

    runLoad(controller.signal)
      .then((data) => setResult({ key, data, error: null }))
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setResult((previous) => ({ key, data: previous.data, error: errorMessage(caught) }))
        }
      })

    // Leaving the page or changing a filter cancels the old request
    return () => controller.abort()
  }, [key])

  const reload = useCallback(() => setAttempt((count) => count + 1), [])
  const settled = result.key === key

  return {
    data: result.data,
    error: settled ? result.error : null,
    loading: !settled,
    reload,
  }
}
