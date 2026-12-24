import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'
import { server } from '../mocks/server'
import { api, ApiError, setUnauthorizedHandler } from './client'

describe('api client', () => {
  it('returns the JSON body', async () => {
    const body = await api.get<{ data: { trackName: string }[] }>('/tracks')
    expect(body.data).toHaveLength(4)
  })

  it('leaves empty filters out of the address', async () => {
    let seen = ''
    server.use(
      http.get('*/api/companies', ({ request }) => {
        seen = new URL(request.url).search
        return HttpResponse.json({ data: [] })
      }),
    )

    await api.get('/companies', { query: { search: '', field: 'Fintech', page: 2 } })
    expect(seen).toBe('?field=Fintech&page=2')
  })

  it('sends cookies and JSON', async () => {
    let request: Request | undefined
    server.use(
      http.post('*/api/companies', ({ request: sent }) => {
        request = sent
        return HttpResponse.json({ data: { companyId: 9 } }, { status: 201 })
      }),
    )

    // Node's Request drops the credentials mode, so read it from the fetch call itself
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    await api.post('/companies', { companyName: 'Cedar Code' })
    expect(fetchSpy.mock.calls[0][1]?.credentials).toBe('include')
    fetchSpy.mockRestore()

    expect(request?.headers.get('Content-Type')).toBe('application/json')
    expect(request?.headers.get('X-Dev-User-Id')).toBeNull()
    expect(await request?.json()).toEqual({ companyName: 'Cedar Code' })
  })

  it("turns the server's { error, details } into an ApiError", async () => {
    server.use(
      http.post('*/api/companies', () =>
        HttpResponse.json(
          { error: 'Validation failed.', details: [{ field: 'companyName', message: 'Required' }] },
          { status: 400 },
        ),
      ),
    )

    const error = await api.post('/companies', {}).catch((caught: unknown) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({
      status: 400,
      message: 'Validation failed.',
      details: [{ field: 'companyName', message: 'Required' }],
    })
  })

  it('never shows a 500 message from the server', async () => {
    server.use(
      http.get('*/api/boom', () =>
        HttpResponse.json({ error: 'pg: syntax error' }, { status: 500 }),
      ),
    )

    await expect(api.get('/boom')).rejects.toThrow(
      'Something went wrong on our side. Try again in a moment.',
    )
  })

  it('gives a clear message when the server is down', async () => {
    server.use(http.get('*/api/tracks', () => HttpResponse.error()))

    await expect(api.get('/tracks')).rejects.toMatchObject({
      status: 0,
      message: "We couldn't reach the server. Check your connection and try again.",
    })
  })

  it('refreshes the sign in once on a 401, then repeats the call', async () => {
    let calls = 0
    let refreshes = 0
    server.use(
      http.get('*/api/staff', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
          : HttpResponse.json({ data: ['ok'] })
      }),
      http.post('*/api/auth/refresh', () => {
        refreshes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await expect(api.get('/staff')).resolves.toEqual({ data: ['ok'] })
    expect(calls).toBe(2)
    expect(refreshes).toBe(1)
  })

  it('sends people to sign in when the refresh fails too', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    server.use(
      http.get('*/api/staff', () =>
        HttpResponse.json({ error: 'Authentication required.' }, { status: 401 }),
      ),
      http.post('*/api/auth/refresh', () =>
        HttpResponse.json({ error: 'Expired.' }, { status: 401 }),
      ),
    )

    await expect(api.get('/staff')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
    setUnauthorizedHandler(null)
  })

  it('repeats the call once even when the refresh fails, for a tab that lost the race', async () => {
    let calls = 0
    server.use(
      http.get('*/api/staff', () => {
        calls += 1
        return calls === 1
          ? HttpResponse.json({ error: 'Authentication required.' }, { status: 401 })
          : HttpResponse.json({ data: ['ok'] })
      }),
      http.post('*/api/auth/refresh', () =>
        HttpResponse.json({ error: 'Please sign in again.' }, { status: 401 }),
      ),
    )

    await expect(api.get('/staff')).resolves.toEqual({ data: ['ok'] })
    expect(calls).toBe(2)
  })

  it('never refreshes for the sign in call itself', async () => {
    let refreshes = 0
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ error: 'Email or password is wrong.' }, { status: 401 }),
      ),
      http.post('*/api/auth/refresh', () => {
        refreshes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await expect(
      api.post('/auth/login', { email: 'a@b.test', password: 'x' }),
    ).rejects.toMatchObject({ status: 401 })
    expect(refreshes).toBe(0)
  })

  it('uses one refresh for many calls that get a 401 together', async () => {
    let refreshes = 0
    let signedIn = false
    server.use(
      http.get('*/api/tracks', () =>
        signedIn
          ? HttpResponse.json({ data: [] })
          : HttpResponse.json({ error: 'Authentication required.' }, { status: 401 }),
      ),
      http.post('*/api/auth/refresh', () => {
        refreshes += 1
        signedIn = true
        return new HttpResponse(null, { status: 204 })
      }),
    )

    await Promise.all([api.get('/tracks'), api.get('/tracks'), api.get('/tracks')])
    expect(refreshes).toBe(1)
  })

  it('downloads a file with the name the server gives', async () => {
    server.use(
      http.get(
        '*/api/placements/overview/export',
        () =>
          new HttpResponse('xlsx bytes', {
            headers: { 'Content-Disposition': 'attachment; filename="Placements-Cohort-4.xlsx"' },
          }),
      ),
    )

    const file = await api.download('/placements/overview/export', 'placements.xlsx')
    expect(file.fileName).toBe('Placements-Cohort-4.xlsx')
    expect(await file.blob.text()).toBe('xlsx bytes')
  })
})
