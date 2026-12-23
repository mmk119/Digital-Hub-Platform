// Exports module: builds the Excel files (SCRUM-38). Pure: the rows come in, a workbook goes out,
// so the tests can open what it builds without a database.
// Every sheet has the same layout: a title, a note, then a table with its header on row 4,
// frozen and filterable. Text is always written as text, never as a formula.

import ExcelJS from 'exceljs'
import type {
  MatchedTrainee,
  NotMatchedTrainee,
  WorkingTrainee,
} from '../placements/placementRepository'

export type Mark = 'Present' | 'Late' | 'Absent' | 'Excused'

// What the attendance register query gives (attendanceRepository.readRegister)
export interface RegisterData {
  days: { date: string; mode: 'Onsite' | 'Remote' }[]
  minRate: number
  trainees: {
    traineeId: number
    fullName: string
    marks: Partial<Record<string, Mark>>
    // A percentage like 87.5, or null with no recorded days
    rate: number | null
  }[]
}

export interface PlacementData {
  notMatched: NotMatchedTrainee[]
  matched: MatchedTrainee[]
  working: WorkingTrainee[]
}

type Value = string | number | Date | null

interface Column {
  header: string
  width: number
  numFmt?: string
  // Numbers and dates sit in the middle, so they never touch the words next to them
  center?: boolean
}

// The table header is on this row: a title above it, a note, then an empty row
export const HEADER_ROW = 4

const DATE_FORMAT = 'd mmm yyyy'
const RATE_FORMAT = '0.0%'

// Light versions of the page's colours
const MARK_FILL: Record<Mark, string> = {
  Present: 'FFE3F4E8',
  Late: 'FFFDF1D8',
  Absent: 'FFFBE3E3',
  Excused: 'FFE2ECFB',
}
const HEADER_FILL = 'FFEFF1F5'
const REMOTE_FILL = 'FFEDE7FB'
const BELOW_COLOR = 'FFB42318'

const OUTCOMES: Record<WorkingTrainee['outcome'], string> = {
  InInternship: 'In internship',
  Kept: 'Kept',
  Left: 'Left',
  NotKept: 'Not kept',
}

const ENROLLMENT: Record<NotMatchedTrainee['enrollmentStatus'], string> = {
  InTraining: 'In training',
  Graduated: 'Graduated',
}

const fill = (argb: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb },
})

// "2026-12-03" as a real Excel date, so it sorts and filters as a date. Times are dropped.
export function excelDate(value: string | null): Date | null {
  const found = value ? /^(\d{4})-(\d{2})-(\d{2})/.exec(value) : null
  return found ? new Date(Date.UTC(Number(found[1]), Number(found[2]) - 1, Number(found[3]))) : null
}

const monthFormat = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const dayFormat = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

// "2026-12" as "December 2026"
export function monthLabel(month: string): string {
  return monthFormat.format(new Date(`${month}-01T00:00:00Z`))
}

// One day's column header, ex: "Tue, Dec 1" and "Remote" under it on a remote day
export function dayHeader(day: RegisterData['days'][number]): string {
  const label = dayFormat.format(new Date(`${day.date}T00:00:00Z`))
  return day.mode === 'Remote' ? `${label}\nRemote` : label
}

// The cohort as people say it: "Cohort 4", "No cohort"
const cohortLabel = (cohortNumber: number | null) =>
  cohortNumber === null ? 'No cohort' : `Cohort ${cohortNumber}`

function newWorkbook(): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'Digital-Hub Platform'
  workbook.created = new Date()
  return workbook
}

// A sheet with the header frozen (and the names, when xSplit is 1), printed landscape and one page wide
function addSheet(workbook: ExcelJS.Workbook, name: string, xSplit = 0): ExcelJS.Worksheet {
  return workbook.addWorksheet(name, {
    views: [{ state: 'frozen', xSplit, ySplit: HEADER_ROW }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  })
}

// Fills a sheet with the shared layout: title, note, header, rows (or a line saying it's empty)
function writeTable(
  sheet: ExcelJS.Worksheet,
  title: string,
  note: string,
  columns: Column[],
  rows: Value[][],
  emptyText: string,
): void {
  sheet.getCell(1, 1).value = title
  sheet.getCell(1, 1).font = { bold: true, size: 14 }
  sheet.getCell(2, 1).value = note
  sheet.getCell(2, 1).font = { color: { argb: 'FF5B6472' } }

  const header = sheet.getRow(HEADER_ROW)
  columns.forEach((column, index) => {
    const cell = header.getCell(index + 1)
    cell.value = column.header
    cell.font = { bold: true }
    cell.fill = fill(HEADER_FILL)
    cell.alignment = {
      vertical: 'middle',
      wrapText: true,
      horizontal: column.center ? 'center' : 'left',
    }
    sheet.getColumn(index + 1).width = column.width
  })

  rows.forEach((values, rowIndex) => {
    const row = sheet.getRow(HEADER_ROW + 1 + rowIndex)
    values.forEach((value, index) => {
      const cell = row.getCell(index + 1)
      cell.value = value
      const column = columns[index]
      if (column?.numFmt && value !== null) cell.numFmt = column.numFmt
      if (column?.center) cell.alignment = { horizontal: 'center' }
    })
  })

  if (rows.length === 0) {
    sheet.getCell(HEADER_ROW + 1, 1).value = emptyText
    sheet.getCell(HEADER_ROW + 1, 1).font = { italic: true, color: { argb: 'FF5B6472' } }
  } else {
    // From the header down to the last row, so every row can be filtered
    sheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW + rows.length, column: columns.length },
    }
  }
}

// One row per trainee, one column per recorded day, the rate and the flag under the minimum
export function buildRegisterWorkbook(
  register: RegisterData,
  cohortNumber: number,
  month: string,
): ExcelJS.Workbook {
  const workbook = newWorkbook()
  const sheet = addSheet(workbook, 'Attendance', 1)
  const { days, minRate } = register

  const columns: Column[] = [
    { header: 'Trainee', width: 28 },
    ...days.map((day) => ({ header: dayHeader(day), width: 12, center: true })),
    { header: 'Attendance rate', width: 16, numFmt: RATE_FORMAT, center: true },
    { header: `Below ${minRate}%`, width: 12, center: true },
  ]
  const rows: Value[][] = register.trainees.map((trainee) => [
    trainee.fullName,
    ...days.map((day) => trainee.marks[day.date] ?? null),
    // Excel keeps 87.5% as 0.875, and the format shows it as a percentage
    trainee.rate === null ? null : trainee.rate / 100,
    trainee.rate === null ? null : trainee.rate < minRate ? 'Yes' : 'No',
  ])

  writeTable(
    sheet,
    `${cohortLabel(cohortNumber)} attendance, ${monthLabel(month)}`,
    'Present and Late count as attended, and excused days are left out of the rate. ' +
      `Rates below ${minRate}% are flagged. A blank day means no mark for that trainee.`,
    columns,
    rows,
    'No attendance recorded this month.',
  )

  // The page's look: the marks coloured, remote days shaded, low rates in red
  const header = sheet.getRow(HEADER_ROW)
  header.height = 32
  days.forEach((day, index) => {
    if (day.mode === 'Remote') header.getCell(index + 2).fill = fill(REMOTE_FILL)
  })
  register.trainees.forEach((trainee, rowIndex) => {
    const row = sheet.getRow(HEADER_ROW + 1 + rowIndex)
    days.forEach((day, index) => {
      const mark = trainee.marks[day.date]
      if (mark) row.getCell(index + 2).fill = fill(MARK_FILL[mark])
    })
    if (trainee.rate !== null && trainee.rate < minRate) {
      const red = { bold: true, color: { argb: BELOW_COLOR } }
      row.getCell(days.length + 2).font = red
      row.getCell(days.length + 3).font = red
    }
  })

  return workbook
}

// Three sheets, like the three columns of the placement board
export function buildPlacementWorkbook(data: PlacementData, filterText: string): ExcelJS.Workbook {
  const workbook = newWorkbook()
  const who = (trainee: NotMatchedTrainee | MatchedTrainee | WorkingTrainee): Value[] => [
    trainee.traineeName,
    cohortLabel(trainee.cohortNumber),
    trainee.trackName,
  ]
  const person: Column[] = [
    { header: 'Trainee', width: 28 },
    { header: 'Cohort', width: 12 },
    { header: 'Track', width: 20 },
  ]
  // "2 trainees", "1 match": the number with its word
  const counted = (count: number, one: string, many: string) =>
    `${count} ${count === 1 ? one : many}`
  // A trainee can wait on several companies, or have had several placements,
  // so these sheets count people and rows apart
  const people = (rows: { traineeId: number }[]) =>
    counted(new Set(rows.map((row) => row.traineeId)).size, 'trainee', 'trainees')

  writeTable(
    addSheet(workbook, 'Not matched'),
    'Not matched',
    `${people(data.notMatched)} not sent to a company yet. ${filterText}.`,
    [...person, { header: 'Status', width: 14 }],
    data.notMatched.map((trainee) => [...who(trainee), ENROLLMENT[trainee.enrollmentStatus]]),
    'No trainees in this group.',
  )

  writeTable(
    addSheet(workbook, 'Matched'),
    'Matched',
    `${people(data.matched)} waiting for a company's answer, on ` +
      `${counted(data.matched.length, 'match', 'matches')}. ${filterText}.`,
    [
      ...person,
      { header: 'Company', width: 26 },
      { header: 'Role', width: 36 },
      { header: 'Sent on', width: 14, numFmt: DATE_FORMAT, center: true },
    ],
    data.matched.map((trainee) => [
      ...who(trainee),
      trainee.companyName,
      trainee.roleTitle,
      excelDate(trainee.sentAt),
    ]),
    'No trainees in this group.',
  )

  writeTable(
    addSheet(workbook, 'Working'),
    'Working',
    `${people(data.working)} placed at a company, ` +
      `${counted(data.working.length, 'placement', 'placements')} in all. ${filterText}.`,
    [
      ...person,
      { header: 'Company', width: 26 },
      { header: 'Role', width: 36 },
      { header: 'Start date', width: 14, numFmt: DATE_FORMAT, center: true },
      { header: 'End date', width: 14, numFmt: DATE_FORMAT, center: true },
      { header: 'Outcome', width: 16 },
    ],
    data.working.map((trainee) => [
      ...who(trainee),
      trainee.companyName,
      trainee.roleTitle,
      excelDate(trainee.startDate),
      excelDate(trainee.endDate),
      OUTCOMES[trainee.outcome],
    ]),
    'No trainees in this group.',
  )

  return workbook
}

// Letters, digits and dashes only, so every system saves the file under the same name
function fileSafe(text: string): string {
  return text.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

// Cohort-4-attendance-2026-12.xlsx
export function registerFileName(cohortNumber: number, month: string): string {
  return `Cohort-${cohortNumber}-attendance-${month}.xlsx`
}

// The placement filters in words, ex: ["Cohort 4", "Full stack"], none for the whole board
export type FilterLabels = string[]

// Placements-2026-12-23.xlsx, or Placements-Cohort-4-Full-stack-2026-12-23.xlsx with filters
export function placementFileName(labels: FilterLabels, today: string): string {
  return `${['Placements', ...labels.map(fileSafe).filter(Boolean), today].join('-')}.xlsx`
}

// The filters in words, for the note on each placement sheet
export function filterText(labels: FilterLabels): string {
  return labels.length ? `Filtered by ${labels.join(', ')}` : 'All cohorts and tracks'
}
