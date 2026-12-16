// Cohorts module repository: the SQL for Tracks, Cohorts, Enrollments and CohortStaff, nothing else.
// Values always go in as $1, $2... never glued into the SQL text.

import { pool } from '../../db/database'
import type { ListTracksQuery } from './cohortSchema'

export interface Track {
  trackId: number
  trackName: string
}

const trackColumns = `TrackID AS "trackId", TrackName AS "trackName"`

export const cohortRepository = {
  // A filter that isn't used is null, and "$1 IS NULL OR ..." makes it always true
  async findTracks(query: ListTracksQuery): Promise<Track[]> {
    const result = await pool.query<Track>(
      `SELECT ${trackColumns} FROM Tracks
       WHERE ($1::text IS NULL OR TrackName ILIKE '%' || $1 || '%')
       ORDER BY TrackID`,
      [query.search ?? null],
    )
    return result.rows
  },

  async findTrackById(id: number): Promise<Track | null> {
    const result = await pool.query<Track>(
      `SELECT ${trackColumns} FROM Tracks WHERE TrackID = $1`,
      [id],
    )
    return result.rows[0] ?? null
  },
}
