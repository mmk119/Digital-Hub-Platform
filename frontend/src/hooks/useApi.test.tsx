import { act, renderHook, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'
import { api } from '../api/client'
import { server } from '../mocks/server'
import { useApi } from './useApi'

interface Tracks {
  data: { trackId: number; trackName: string }[]
}

describe('useApi', () => {
  it('goes from loading to data', async () => {
    const { result } = renderHook(() =>
      useApi((signal) => api.get<Tracks>('/tracks', { signal }), []),
    )

    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.data?.data).toHaveLength(4)
    expect(result.current.error).toBeNull()
  })

  it('loads again when a filter changes', async () => {
    const { result, rerender } = renderHook(
      ({ search }) =>
        useApi((signal) => api.get<Tracks>('/tracks', { query: { search }, signal }), [search]),
      { initialProps: { search: '' } },
    )
    await waitFor(() => expect(result.current.data?.data).toHaveLength(4))

    rerender({ search: 'eng' })
    expect(result.current.loading).toBe(true)
    await waitFor(() =>
      expect(result.current.data?.data).toEqual([
        { trackId: 3, trackName: 'English', isCohortTrack: false },
      ]),
    )
  })

  it('shows the error, then loads again with reload', async () => {
    server.use(
      http.get('*/api/tracks', () => HttpResponse.json({ error: 'Nope.' }, { status: 404 }), {
        once: true,
      }),
    )
    const { result } = renderHook(() =>
      useApi((signal) => api.get<Tracks>('/tracks', { signal }), []),
    )

    await waitFor(() => expect(result.current.error).toBe('Nope.'))

    act(() => result.current.reload())
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data?.data).toHaveLength(4))
    expect(result.current.error).toBeNull()
  })
})
