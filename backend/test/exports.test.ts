// SCRUM-38: the Excel files, built from fixed rows and opened again, with no database.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import ExcelJS from 'exceljs'
import { todayInBeirut } from '../src/modules/exports/exportService'
import {
  HEADER_ROW,
  buildPlacementWorkbook,
  buildRegisterWorkbook,
  dayHeader,
  excelDate,
  filterText,
  monthLabel,
  placementFileName,
  registerFileName,
  type PlacementData,
  type RegisterData,
} from '../src/modules/exports/exportWorkbooks'

// Writes the workbook to bytes and reads it back, like Excel opening the downloaded file
async function reopen(workbook: ExcelJS.Workbook): Promise<ExcelJS.Workbook> {
  const copy = new ExcelJS.Workbook()
  await copy.xlsx.load(await workbook.xlsx.writeBuffer())
  return copy
}

function rowValues(sheet: ExcelJS.Worksheet, row: number, columns: number): unknown[] {
  return Array.from({ length: columns }, (_, index) => sheet.getCell(row, index + 1).value)
}

const register: RegisterData = {
  days: [
    { date: '2026-12-01', mode: 'Onsite' },
    { date: '2026-12-02', mode: 'Remote' },
    { date: '2026-12-03', mode: 'Onsite' },
  ],
  minRate: 80,
  trainees: [
    {
      traineeId: 24,
      fullName: 'Bilal Odeh',
      marks: { '2026-12-01': 'Present', '2026-12-02': 'Late', '2026-12-03': 'Absent' },
      rate: 66.7,
    },
    // Joined on Dec 2, so Dec 1 has no mark
    {
      traineeId: 25,
      fullName: 'Jeneen Abou Laila',
      marks: { '2026-12-02': 'Excused', '2026-12-03': 'Present' },
      rate: 80,
    },
    { traineeId: 26, fullName: 'New Trainee', marks: {}, rate: null },
  ],
}

test('The register file: one row per trainee, one column per day, the rate and the flag', async () => {
  const workbook = await reopen(buildRegisterWorkbook(register, 4, '2026-12'))
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    ['Attendance'],
  )
  const sheet = workbook.getWorksheet('Attendance')!

  assert.equal(sheet.getCell('A1').value, 'Cohort 4 attendance, December 2026')
  assert.match(String(sheet.getCell('A2').value), /Rates below 80% are flagged/)
  assert.deepEqual(rowValues(sheet, HEADER_ROW, 6), [
    'Trainee',
    'Tue, Dec 1',
    'Wed, Dec 2\nRemote',
    'Thu, Dec 3',
    'Attendance rate',
    'Below 80%',
  ])
  assert.deepEqual(rowValues(sheet, 5, 6), [
    'Bilal Odeh',
    'Present',
    'Late',
    'Absent',
    0.667,
    'Yes',
  ])
  // 80% exactly is not below 80%, the same rule as the page
  assert.deepEqual(rowValues(sheet, 6, 6), [
    'Jeneen Abou Laila',
    null,
    'Excused',
    'Present',
    0.8,
    'No',
  ])
  // No recorded days: no rate and no flag, never 0%
  assert.deepEqual(rowValues(sheet, 7, 6), ['New Trainee', null, null, null, null, null])

  // The rate is a real number shown as a percentage, so Excel can sort and average it
  assert.equal(sheet.getCell(5, 5).numFmt, '0.0%')
  assert.equal(sheet.getCell(5, 5).font?.bold, true)
  assert.equal(sheet.getCell(6, 5).font?.bold, undefined)
  // The page's colours, and the remote day shaded in the header
  assert.deepEqual((sheet.getCell(5, 4).fill as ExcelJS.FillPattern).fgColor, { argb: 'FFFBE3E3' })
  assert.deepEqual((sheet.getCell(HEADER_ROW, 3).fill as ExcelJS.FillPattern).fgColor, {
    argb: 'FFEDE7FB',
  })
  // Header and names stay in view, and the header can filter
  const view = sheet.views[0] as ExcelJS.WorksheetViewFrozen
  assert.equal(view.state, 'frozen')
  assert.equal(view.xSplit, 1)
  assert.equal(view.ySplit, HEADER_ROW)
  assert.equal(sheet.pageSetup.orientation, 'landscape')
})

test('A month with no attendance still gives a file that says so', async () => {
  const empty: RegisterData = { days: [], minRate: 75, trainees: [] }
  const sheet = (await reopen(buildRegisterWorkbook(empty, 6, '2027-02'))).getWorksheet(
    'Attendance',
  )!

  assert.equal(sheet.getCell('A1').value, 'Cohort 6 attendance, February 2027')
  assert.deepEqual(rowValues(sheet, HEADER_ROW, 3), ['Trainee', 'Attendance rate', 'Below 75%'])
  assert.equal(sheet.getCell(5, 1).value, 'No attendance recorded this month.')
})

const placements: PlacementData = {
  notMatched: [
    {
      traineeId: 30,
      traineeName: 'Hiba Shaker',
      cohortId: 4,
      cohortNumber: 4,
      trackId: 1,
      trackName: 'Full stack',
      enrollmentStatus: 'InTraining',
    },
    {
      traineeId: 31,
      traineeName: 'No Cohort Yet',
      cohortId: null,
      cohortNumber: null,
      trackId: null,
      trackName: null,
      enrollmentStatus: 'Graduated',
    },
  ],
  matched: [
    {
      traineeId: 32,
      traineeName: 'Aya Mustafa',
      cohortId: 3,
      cohortNumber: 3,
      trackId: 1,
      trackName: 'Full stack',
      matchId: 11,
      hiringRequestId: 4,
      companyId: 4,
      companyName: 'Tyre Tech Labs',
      roleTitle: 'Junior React developer',
      sentAt: '2026-12-14 10:30:00',
    },
  ],
  working: [
    {
      traineeId: 33,
      traineeName: 'Salma Najjar',
      cohortId: 1,
      cohortNumber: 1,
      trackId: 1,
      trackName: 'Full stack',
      placementId: 2,
      matchId: 3,
      hiringRequestId: 1,
      companyId: 1,
      companyName: 'Cedar Code Studio',
      roleTitle: 'Junior full stack developer',
      startDate: '2026-01-12',
      endDate: '2026-03-12',
      outcome: 'NotKept',
    },
    {
      traineeId: 34,
      traineeName: 'Fadi Issa',
      cohortId: 3,
      cohortNumber: 3,
      trackId: 1,
      trackName: 'Full stack',
      placementId: 5,
      matchId: 9,
      hiringRequestId: 3,
      companyId: 3,
      companyName: 'Olive Cloud',
      roleTitle: 'Junior backend developer',
      startDate: '2026-10-19',
      endDate: null,
      outcome: 'InInternship',
    },
  ],
}

test('The placement file: three sheets like the board, with real dates and plain words', async () => {
  const workbook = await reopen(buildPlacementWorkbook(placements, 'Filtered by Cohort 4'))
  assert.deepEqual(
    workbook.worksheets.map((sheet) => sheet.name),
    ['Not matched', 'Matched', 'Working'],
  )

  const notMatched = workbook.getWorksheet('Not matched')!
  assert.equal(
    notMatched.getCell('A2').value,
    '2 trainees not sent to a company yet. Filtered by Cohort 4.',
  )
  assert.deepEqual(rowValues(notMatched, HEADER_ROW, 4), ['Trainee', 'Cohort', 'Track', 'Status'])
  assert.deepEqual(rowValues(notMatched, 5, 4), [
    'Hiba Shaker',
    'Cohort 4',
    'Full stack',
    'In training',
  ])
  assert.deepEqual(rowValues(notMatched, 6, 4), ['No Cohort Yet', 'No cohort', null, 'Graduated'])

  const matched = workbook.getWorksheet('Matched')!
  assert.equal(
    matched.getCell('A2').value,
    "1 trainee waiting for a company's answer, on 1 match. Filtered by Cohort 4.",
  )
  assert.deepEqual(rowValues(matched, 5, 6), [
    'Aya Mustafa',
    'Cohort 3',
    'Full stack',
    'Tyre Tech Labs',
    'Junior React developer',
    new Date(Date.UTC(2026, 11, 14)),
  ])
  assert.equal(matched.getCell(5, 6).numFmt, 'd mmm yyyy')

  const working = workbook.getWorksheet('Working')!
  assert.deepEqual(rowValues(working, HEADER_ROW, 8), [
    'Trainee',
    'Cohort',
    'Track',
    'Company',
    'Role',
    'Start date',
    'End date',
    'Outcome',
  ])
  assert.deepEqual(rowValues(working, 5, 8), [
    'Salma Najjar',
    'Cohort 1',
    'Full stack',
    'Cedar Code Studio',
    'Junior full stack developer',
    new Date(Date.UTC(2026, 0, 12)),
    new Date(Date.UTC(2026, 2, 12)),
    'Not kept',
  ])
  // Still running: no end date, and the outcome in words
  assert.equal(working.getCell(6, 7).value, null)
  assert.equal(working.getCell(6, 8).value, 'In internship')
  // The filter runs from the header to the last row: 2 placements, rows 5 and 6
  assert.deepEqual(working.autoFilter, 'A4:H6')
  assert.equal(
    working.getCell('A2').value,
    '2 trainees placed at a company, 2 placements in all. Filtered by Cohort 4.',
  )
})

test('An empty group says so instead of showing an empty table', async () => {
  const workbook = await reopen(
    buildPlacementWorkbook({ notMatched: [], matched: [], working: [] }, 'All cohorts and tracks'),
  )
  for (const sheet of workbook.worksheets) {
    assert.equal(sheet.getCell(5, 1).value, 'No trainees in this group.')
    assert.match(String(sheet.getCell('A2').value), /^0 trainees .*All cohorts and tracks\.$/)
    // Nothing to filter, so no filter at all (never a range over an empty row)
    assert.equal(sheet.autoFilter, undefined)
  }
})

test('The register filter covers every trainee row, not only the header', async () => {
  const sheet = (await reopen(buildRegisterWorkbook(register, 4, '2026-12'))).getWorksheet(
    'Attendance',
  )!
  // 3 trainees on rows 5 to 7, 6 columns: Trainee, 3 days, the rate and the flag
  assert.equal(sheet.autoFilter, 'A4:F7')
})

test('A trainee on two lists or with two placements is one trainee, with each row kept', async () => {
  const [match] = placements.matched
  const [placement] = placements.working
  const workbook = await reopen(
    buildPlacementWorkbook(
      {
        notMatched: [],
        // Waiting on two companies at the same time
        matched: [
          match,
          {
            ...match,
            matchId: 12,
            companyName: 'Olive Cloud',
            roleTitle: 'Junior backend developer',
          },
        ],
        // An old placement that ended, then a new one
        working: [
          placement,
          { ...placement, placementId: 6, companyName: 'Olive Cloud', outcome: 'InInternship' },
        ],
      },
      'All cohorts and tracks',
    ),
  )

  const matched = workbook.getWorksheet('Matched')!
  assert.equal(
    matched.getCell('A2').value,
    "1 trainee waiting for a company's answer, on 2 matches. All cohorts and tracks.",
  )
  assert.deepEqual(
    [matched.getCell(5, 4).value, matched.getCell(6, 4).value],
    ['Tyre Tech Labs', 'Olive Cloud'],
  )
  assert.equal(matched.autoFilter, 'A4:F6')

  const working = workbook.getWorksheet('Working')!
  assert.equal(
    working.getCell('A2').value,
    '1 trainee placed at a company, 2 placements in all. All cohorts and tracks.',
  )
  assert.deepEqual(
    [working.getCell(5, 8).value, working.getCell(6, 8).value],
    ['Not kept', 'In internship'],
  )
  assert.equal(working.autoFilter, 'A4:H6')
})

test('A name that starts with = stays text, never a formula', async () => {
  const sneaky: RegisterData = {
    days: [{ date: '2026-12-01', mode: 'Onsite' }],
    minRate: 80,
    trainees: [{ traineeId: 1, fullName: '=HYPERLINK("http://x")', marks: {}, rate: null }],
  }
  const sheet = (await reopen(buildRegisterWorkbook(sneaky, 4, '2026-12'))).getWorksheet(
    'Attendance',
  )!
  assert.equal(sheet.getCell(5, 1).type, ExcelJS.ValueType.String)
  assert.equal(sheet.getCell(5, 1).value, '=HYPERLINK("http://x")')
})

test('File names: clear, the filters in them, and safe on every system', () => {
  assert.equal(registerFileName(4, '2026-12'), 'Cohort-4-attendance-2026-12.xlsx')
  assert.equal(placementFileName([], '2026-12-23'), 'Placements-2026-12-23.xlsx')
  assert.equal(
    placementFileName(['Cohort 4', 'Full stack'], '2026-12-23'),
    'Placements-Cohort-4-Full-stack-2026-12-23.xlsx',
  )
  assert.equal(
    placementFileName(['Mobile development / iOS'], '2026-12-23'),
    'Placements-Mobile-development-iOS-2026-12-23.xlsx',
  )
  // A label with no safe letters is left out, never an empty part
  assert.equal(placementFileName(['تطوير'], '2026-12-23'), 'Placements-2026-12-23.xlsx')
  assert.equal(filterText([]), 'All cohorts and tracks')
  assert.equal(filterText(['Cohort 4', 'Full stack']), 'Filtered by Cohort 4, Full stack')
})

test('Dates and words: UTC days, month names and Beirut today', () => {
  assert.deepEqual(excelDate('2026-12-14 23:59:59'), new Date(Date.UTC(2026, 11, 14)))
  assert.equal(excelDate(null), null)
  assert.equal(excelDate('not a date'), null)
  assert.equal(monthLabel('2026-01'), 'January 2026')
  assert.equal(dayHeader({ date: '2026-12-02', mode: 'Remote' }), 'Wed, Dec 2\nRemote')
  // 23:30 UTC on Dec 22 is already Dec 23 in Beirut
  assert.equal(todayInBeirut(new Date('2026-12-22T23:30:00Z')), '2026-12-23')
})
