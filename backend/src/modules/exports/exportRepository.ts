// Exports module repository: the names the files are called by. The rows themselves come from
// the attendance and placements repositories, imported as they are.

import { pool } from '../../db/database'

export interface FilterNames {
  cohortNumber: number | null
  trackName: string | null
}

export const exportRepository = {
  // The cohort's number for the file name, or null when the cohort doesn't exist
  async findCohortNumber(cohortId: number): Promise<number | null> {
    const result = await pool.query<{ cohortNumber: number }>(
      'SELECT CohortNumber AS "cohortNumber" FROM Cohorts WHERE CohortID = $1',
      [cohortId],
    )
    return result.rows[0]?.cohortNumber ?? null
  },

  // The filters of the placement overview, as words for the file name and the title
  async findFilterNames(cohortId: number | null, trackId: number | null): Promise<FilterNames> {
    const result = await pool.query<FilterNames>(
      `SELECT (SELECT CohortNumber FROM Cohorts WHERE CohortID = $1) AS "cohortNumber",
              (SELECT TrackName FROM Tracks WHERE TrackID = $2) AS "trackName"`,
      [cohortId, trackId],
    )
    return result.rows[0]
  },
}
