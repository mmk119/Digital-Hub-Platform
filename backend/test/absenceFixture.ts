// Each integration file gets its own cohort and trainee.
import { randomUUID, randomInt } from 'node:crypto'
import type { TestContext } from 'node:test'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { listen } from './helpers'
export async function fixture(t: TestContext) {
  const server = await listen(app)
  const { id: cohort, days } = (
    await pool.query(
      `INSERT INTO Cohorts(CohortNumber,TrackID,StartDate,EndDate,Status) VALUES($1,1,current_date-20,current_date+20,'InTraining') RETURNING CohortID AS id,ARRAY(SELECT ((now() AT TIME ZONE 'Asia/Beirut')::date-i)::text FROM generate_series(0,8) i) AS days`,
      [randomInt(1000000, 2000000000)],
    )
  ).rows[0]
  const trainee: number = (
    await pool.query(
      "INSERT INTO Users(FullName,Email,PasswordHash,Role) VALUES('Test trainee',$1,'disabled','Trainee') RETURNING UserID AS id",
      [randomUUID() + '@example.test'],
    )
  ).rows[0].id
  t.after(async () => {
    await server.close()
    try {
      await pool.query('DELETE FROM AttendanceDays WHERE CohortID=$1', [cohort])
      await pool.query('DELETE FROM AbsenceRequests WHERE TraineeID=$1', [trainee])
      await pool.query('DELETE FROM Enrollments WHERE CohortID=$1', [cohort])
      await pool.query('DELETE FROM CohortStaff WHERE CohortID=$1', [cohort])
      await pool.query('DELETE FROM Cohorts WHERE CohortID=$1', [cohort])
      await pool.query('DELETE FROM Users WHERE UserID=$1', [trainee])
    } finally {
      await pool.end()
    }
  })
  await pool.query(
    "INSERT INTO CohortStaff(CohortID,TrackID,UserID,Position) VALUES($1,1,3,'Lead')",
    [cohort],
  )
  await pool.query(
    'INSERT INTO Enrollments(TraineeID,CohortID,JoinedAt) VALUES($1,$2,current_date-15)',
    [trainee, cohort],
  )
  async function call(user: number, path: string, method = 'GET', body?: unknown) {
    const response = await fetch(server.baseUrl + '/api/' + path, {
      method,
      headers: { 'X-Dev-User-Id': String(user), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { code: response.status, ...(await response.json()) }
  }
  const create = (start = 0, end = 0) =>
    call(trainee, 'me/absence-requests', 'POST', {
      startDate: days[start],
      endDate: days[end],
      reason: 'Medical appointment',
    })
  const review = (id: number, status = 'Approved', user = 3) =>
    call(user, 'absence-requests/' + id, 'PATCH', { status })
  return { call, cohort, trainee, days, create, review }
}
