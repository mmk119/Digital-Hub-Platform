// Fake answers for the cohorts module while its API is being built. Owner: Mohammad.
// Copy this file for your module (ex: mocks/companies.ts) and add it in mocks/handlers.ts.

import { http, HttpResponse } from 'msw'

export const tracks = [
  { trackId: 1, trackName: 'Full stack' },
  { trackId: 2, trackName: 'Mobile development' },
  { trackId: 3, trackName: 'English' },
  { trackId: 4, trackName: 'Life skills' },
]

export const cohortHandlers = [
  // Same shape as the real GET /api/tracks: { data: Track[] }
  http.get('*/api/tracks', ({ request }) => {
    const search = new URL(request.url).searchParams.get('search')?.toLowerCase() ?? ''
    return HttpResponse.json({
      data: tracks.filter((track) => track.trackName.toLowerCase().includes(search)),
    })
  }),

  http.get('*/api/tracks/:id', ({ params }) => {
    const track = tracks.find((item) => item.trackId === Number(params.id))
    return track
      ? HttpResponse.json({ data: track })
      : HttpResponse.json({ error: 'Track not found.' }, { status: 404 })
  }),
]
