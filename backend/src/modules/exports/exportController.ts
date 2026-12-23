// Exports module controller: sends the Excel files with headers that make the browser download
// them under a clear name.

import type { Request, Response } from 'express'
import { exportService, type ExcelFile } from './exportService'

export const XLSX_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

function sendExcel(res: Response, file: ExcelFile): void {
  // The names are built from letters, digits and dashes only, so they never need escaping
  res.setHeader('Content-Type', XLSX_TYPE)
  res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`)
  // Trainee names and attendance: never kept by a shared cache
  res.setHeader('Cache-Control', 'private, no-store')
  res.send(file.content)
}

export const exportController = {
  async register(req: Request, res: Response): Promise<void> {
    sendExcel(res, await exportService.registerFile(req.params.id, req.query))
  },

  async placements(req: Request, res: Response): Promise<void> {
    sendExcel(res, await exportService.placementFile(req.query))
  },
}
