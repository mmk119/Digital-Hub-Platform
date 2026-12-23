// Exports module service (SCRUM-38): the register and the placement overview as Excel files.
// It checks the query with the same schemas as the pages and reads the rows with the same
// queries, imported from the attendance and placements modules, so a file always shows exactly
// what the page shows.

import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import { readRegister } from '../attendance/attendanceRepository'
import { registerQuery } from '../attendance/attendanceSchema'
import { findPlacementOverview } from '../placements/placementRepository'
import { placementOverviewQuerySchema } from '../placements/placementSchema'
import { exportRepository } from './exportRepository'
import {
  buildPlacementWorkbook,
  buildRegisterWorkbook,
  filterText,
  placementFileName,
  registerFileName,
  type FilterLabels,
  type RegisterData,
} from './exportWorkbooks'
import type ExcelJS from 'exceljs'

export interface ExcelFile {
  fileName: string
  content: Buffer
}

// Today in Lebanon, ex: "2026-12-23", for the placement file name
export function todayInBeirut(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut' }).format(now)
}

async function toFile(workbook: ExcelJS.Workbook, fileName: string): Promise<ExcelFile> {
  return { fileName, content: Buffer.from(await workbook.xlsx.writeBuffer()) }
}

export const exportService = {
  // GET /api/cohorts/:id/register/export?month=2026-12
  async registerFile(id: unknown, query: unknown): Promise<ExcelFile> {
    const cohortId = parseId(id, 'Cohort id')
    const { month } = parseInput(registerQuery, query)

    const cohortNumber = await exportRepository.findCohortNumber(cohortId)
    if (cohortNumber === null) {
      throw new HttpError(404, 'Cohort not found.')
    }

    const register = (await readRegister(cohortId, `${month}-01`)) as RegisterData | undefined
    if (!register) {
      throw new HttpError(404, 'Cohort not found.')
    }

    return toFile(
      buildRegisterWorkbook(register, cohortNumber, month),
      registerFileName(cohortNumber, month),
    )
  },

  // GET /api/placements/overview/export?cohortId=&trackId=
  async placementFile(query: unknown, now = new Date()): Promise<ExcelFile> {
    const filters = parseInput(placementOverviewQuerySchema, query)

    const [overview, names] = await Promise.all([
      findPlacementOverview(filters),
      exportRepository.findFilterNames(filters.cohortId ?? null, filters.trackId ?? null),
    ])

    // Like the page, an unknown cohort or track is an empty board, never a guess
    const labels: FilterLabels = []
    if (filters.cohortId !== undefined) {
      labels.push(
        names.cohortNumber === null ? 'an unknown cohort' : `Cohort ${names.cohortNumber}`,
      )
    }
    if (filters.trackId !== undefined) {
      labels.push(names.trackName ?? 'an unknown track')
    }

    return toFile(
      buildPlacementWorkbook(overview, filterText(labels)),
      placementFileName(labels, todayInBeirut(now)),
    )
  },
}
