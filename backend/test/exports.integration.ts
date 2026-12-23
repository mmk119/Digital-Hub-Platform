// SCRUM-38: the Excel exports against the real database: the same rows as the pages, the same
// access as the pages, and headers that download a clearly named file.
// Needs the database: docker compose up -d, then npm run db:reset
import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import { after, before, test } from 'node:test'
import ExcelJS from 'exceljs'
import { app } from '../src/app'
import { pool } from '../src/db/database'
import { HEADER_ROW } from '../src/modules/exports/exportWorkbooks'
import { listen } from './helpers'

// Seed people: 1 director, 2 admin, 3 Rim (lead trainer), 4 a trainer not on our cohort,
// 9 employment officer, 12 a trainee
const DIRECTOR = 1
const ADMIN = 2
const RIM = 3
const TRAINER = 4
const OFFICER = 9
const TRAINEE = 12

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

let baseUrl: string
let close: () => Promise<void>
let cohortId: number
let cohortNumber: number
const trainees: number[] = []

function get(path: string, user?: number): Promise<Response> {
  return fetch(baseUrl + '/api' + path, {
    headers: user ? { 'X-Dev-User-Id': String(user) } : {},
  })
}

async function workbookOf(response: Response): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await response.arrayBuffer())
  return workbook
}

// The table of a sheet: the header row, then every row under it with something in column A
function tableRows(sheet: ExcelJS.Worksheet, columns: number): unknown[][] {
  const rows: unknown[][] = []
  for (let row = HEADER_ROW; row <= sheet.rowCount; row += 1) {
    if (sheet.getCell(row, 1).value === null) continue
    rows.push(Array.from({ length: columns }, (_, index) => sheet.getCell(row, index + 1).value))
  }
  return rows
}

before(async () => {
  ;({ baseUrl, close } = await listen(app))

  // Our own closed cohort, with Rim as its lead, so nothing else in the tests changes it
  cohortNumber = randomInt(1_000_000, 2_000_000_000)
  const cohort = await pool.query<{ id: number }>(
    `INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status)
     VALUES ($1, 1, '2026-11-01', '2027-01-31', 'Closed') RETURNING CohortID AS id`,
    [cohortNumber],
  )
  cohortId = cohort.rows[0].id
  await pool.query(
    `INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES ($1, 1, $2, 'Lead')`,
    [cohortId, RIM],
  )

  // Our own trainees, turned off and dropped, so matching and the placement board never see them
  for (const name of ['Zeina Export', 'Adam Export']) {
    const user = await pool.query<{ id: number }>(
      `INSERT INTO Users (FullName, Email, PasswordHash, Role, IsActive)
       VALUES ($1, $2, 'not-a-real-hash', 'Trainee', FALSE) RETURNING UserID AS id`,
      [name, randomUUID() + '@example.test'],
    )
    trainees.push(user.rows[0].id)
  }
  const [zeina, adam] = trainees
  // Adam joined on Dec 2, so Dec 1 is blank for him
  await pool.query(
    `INSERT INTO Enrollments (TraineeID, CohortID, JoinedAt, LeftAt, Status) VALUES
     ($2, $1, '2026-11-01', '2027-01-31', 'Dropped'),
     ($3, $1, '2026-12-02', '2027-01-31', 'Dropped')`,
    [cohortId, zeina, adam],
  )
  await pool.query(
    `WITH days AS (
       INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy)
       SELECT $1, d, CASE WHEN d = '2026-12-02' THEN 'Remote' ELSE 'Onsite' END::attendance_mode, $4
       FROM unnest(ARRAY['2026-12-01', '2026-12-02', '2026-12-03']::date[]) d
       RETURNING AttendanceDayID, AttendanceDate
     )
     INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime)
     SELECT AttendanceDayID, t.id, t.status::attendance_status,
            CASE WHEN t.status = 'Late' THEN TIME '09:20' END
     FROM days
     JOIN (VALUES
       ($2::int, DATE '2026-12-01', 'Present'), ($2, DATE '2026-12-02', 'Late'),
       ($2, DATE '2026-12-03', 'Present'),
       ($3::int, DATE '2026-12-02', 'Excused'), ($3, DATE '2026-12-03', 'Absent')
     ) AS t(id, day, status) ON t.day = days.AttendanceDate`,
    [cohortId, zeina, adam, RIM],
  )
})

after(async () => {
  try {
    await pool.query('DELETE FROM AttendanceDays WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM Enrollments WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM CohortStaff WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM Cohorts WHERE CohortID = $1', [cohortId])
    await pool.query('DELETE FROM Users WHERE UserID = ANY($1::int[])', [trainees])
  } finally {
    await close()
    await pool.end()
  }
})

test('The register file has every day, mark, rate and flag of the month', async () => {
  const response = await get(`/cohorts/${cohortId}/register/export?month=2026-12`, RIM)

  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), XLSX)
  assert.equal(
    response.headers.get('content-disposition'),
    `attachment; filename="Cohort-${cohortNumber}-attendance-2026-12.xlsx"`,
  )
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.equal(response.headers.get('access-control-expose-headers'), 'Content-Disposition')

  const sheet = (await workbookOf(response)).getWorksheet('Attendance')!
  assert.equal(sheet.getCell('A1').value, `Cohort ${cohortNumber} attendance, December 2026`)
  assert.deepEqual(tableRows(sheet, 6), [
    ['Trainee', 'Tue, Dec 1', 'Wed, Dec 2\nRemote', 'Thu, Dec 3', 'Attendance rate', 'Below 80%'],
    // Alphabetical, like the page. Adam: Excused and Absent out of his 2 days
    ['Adam Export', null, 'Excused', 'Absent', 0, 'Yes'],
    // Zeina: Present, Late, Present: 100%
    ['Zeina Export', 'Present', 'Late', 'Present', 1, 'No'],
  ])
})

test('A month with no attendance downloads a file that says so', async () => {
  const response = await get(`/cohorts/${cohortId}/register/export?month=2027-01`, RIM)
  assert.equal(response.status, 200)
  const sheet = (await workbookOf(response)).getWorksheet('Attendance')!
  assert.equal(sheet.getCell(HEADER_ROW + 1, 1).value, 'No attendance recorded this month.')
})

test('The register export has the same access as the register page', async () => {
  const path = `/cohorts/${cohortId}/register/export?month=2026-12`
  assert.equal((await get(path)).status, 401)
  assert.equal((await get(path, DIRECTOR)).status, 200)
  assert.equal((await get(path, ADMIN)).status, 200)
  // A trainer who doesn't teach this cohort can't tell it exists
  assert.equal((await get(path, TRAINER)).status, 404)
  assert.equal((await get(path, OFFICER)).status, 403)

  const trainee = await get(path, TRAINEE)
  assert.equal(trainee.status, 403)
  assert.deepEqual(await trainee.json(), { error: "You don't have access to this." })
})

test('The register export checks its month and its cohort', async () => {
  for (const month of ['', '2026-13', '2026-1', '0000-01', 'December']) {
    const response = await get(`/cohorts/${cohortId}/register/export?month=${month}`, RIM)
    assert.equal(response.status, 400, month)
    assert.equal((await response.json()).details[0].field, 'month')
  }
  assert.equal((await get(`/cohorts/${cohortId}/register/export`, RIM)).status, 400)
  assert.equal((await get('/cohorts/abc/register/export?month=2026-12', DIRECTOR)).status, 400)
  const unknown = await get('/cohorts/2147483647/register/export?month=2026-12', DIRECTOR)
  assert.equal(unknown.status, 404)
  assert.deepEqual(await unknown.json(), { error: 'Cohort not found.' })
})

test('The seed register file matches the register page cell for cell', async () => {
  const month = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' })
    .format(new Date())
    .slice(0, 7)
  const page = async () =>
    (await (await get(`/cohorts/4/register?month=${month}`, RIM)).json()).data

  // Other test files take attendance at the same time: compare only a moment nothing changed
  for (let attempt = 1; ; attempt += 1) {
    const before = await page()
    const response = await get(`/cohorts/4/register/export?month=${month}`, RIM)
    const after = await page()
    if (JSON.stringify(before) !== JSON.stringify(after) && attempt < 5) continue

    const sheet = (await workbookOf(response)).getWorksheet('Attendance')!
    const days: { date: string }[] = before.days
    const expected = before.trainees.map(
      (trainee: { fullName: string; marks: Record<string, string>; rate: number | null }) => [
        trainee.fullName,
        ...days.map((day) => trainee.marks[day.date] ?? null),
        trainee.rate === null ? null : trainee.rate / 100,
        trainee.rate === null ? null : trainee.rate < before.minRate ? 'Yes' : 'No',
      ],
    )
    assert.ok(expected.length > 0, 'the seed has attendance this month')
    assert.deepEqual(tableRows(sheet, days.length + 3).slice(1), expected)
    break
  }
})

test('The placement file has the three groups of the board, with the same filters', async () => {
  const names = (items: { traineeName: string }[]) => items.map((item) => item.traineeName)

  for (const query of ['', '?cohortId=4&trackId=1', '?cohortId=3']) {
    const page = async () =>
      (await (await get(`/placements/overview${query}`, OFFICER)).json()).data

    // Other test files send lists and change outcomes at the same time, as above
    for (let attempt = 1; ; attempt += 1) {
      const before = await page()
      const response = await get(`/placements/overview/export${query}`, OFFICER)
      const after = await page()
      if (JSON.stringify(before) !== JSON.stringify(after) && attempt < 5) continue

      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), XLSX)
      const workbook = await workbookOf(response)
      assert.deepEqual(
        workbook.worksheets.map((sheet) => sheet.name),
        ['Not matched', 'Matched', 'Working'],
      )
      const sheetNames = (name: string, columns: number) =>
        tableRows(workbook.getWorksheet(name)!, columns)
          .slice(1)
          .map((row) => row[0])
          .filter((name) => name !== 'No trainees in this group.')

      assert.deepEqual(sheetNames('Not matched', 4), names(before.notMatched.items), query)
      assert.deepEqual(sheetNames('Matched', 6), names(before.matched.items), query)
      assert.deepEqual(sheetNames('Working', 8), names(before.working.items), query)

      // The working rows carry the company, the dates and the outcome in words
      const working = tableRows(workbook.getWorksheet('Working')!, 8).slice(1)
      before.working.items.forEach(
        (
          item: { companyName: string; startDate: string; endDate: string | null },
          index: number,
        ) => {
          assert.equal(working[index][3], item.companyName)
          assert.equal((working[index][5] as Date).toISOString().slice(0, 10), item.startDate)
          assert.equal(
            working[index][6] === null
              ? null
              : (working[index][6] as Date).toISOString().slice(0, 10),
            item.endDate,
          )
        },
      )
      break
    }
  }
})

test('The placement file is named after its filters', async () => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(new Date())
  const named = async (query: string) =>
    (await get(`/placements/overview/export${query}`, DIRECTOR)).headers.get('content-disposition')

  assert.equal(await named(''), `attachment; filename="Placements-${today}.xlsx"`)
  assert.equal(
    await named('?cohortId=4&trackId=1'),
    `attachment; filename="Placements-Cohort-4-Full-stack-${today}.xlsx"`,
  )

  // Like the page, an unknown track is an empty board; the file says which filter it was
  const response = await get('/placements/overview/export?trackId=2147483647', DIRECTOR)
  assert.equal(response.status, 200)
  const sheet = (await workbookOf(response)).getWorksheet('Not matched')!
  assert.equal(
    sheet.getCell('A2').value,
    '0 trainees not sent to a company yet. Filtered by an unknown track.',
  )
})

test('The placement export has the same access as the placement page', async () => {
  const path = '/placements/overview/export'
  assert.equal((await get(path)).status, 401)
  assert.equal((await get(path, DIRECTOR)).status, 200)
  assert.equal((await get(path, OFFICER)).status, 200)
  assert.equal((await get(path, ADMIN)).status, 403)
  assert.equal((await get(path, RIM)).status, 403)
  assert.equal((await get(path, TRAINEE)).status, 403)
})

test('The placement export checks its filters', async () => {
  for (const [query, field] of [
    ['?cohortId=0', 'cohortId'],
    ['?cohortId=abc', 'cohortId'],
    ['?trackId=-1', 'trackId'],
    ['?cohortId=1&cohortId=2', 'cohortId'],
    ['?status=Working', 'input'],
  ]) {
    const response = await get(`/placements/overview/export${query}`, OFFICER)
    assert.equal(response.status, 400, query)
    const body = await response.json()
    assert.ok(
      body.details.some((detail: { field: string }) => detail.field === field),
      `${query}: ${JSON.stringify(body.details)}`,
    )
  }
})
