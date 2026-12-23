// Fake Excel downloads for the mocks (SCRUM-38): the real files come from the API's exports
// module. The bytes don't matter here, only the headers the page reads.
import { HttpResponse } from 'msw'

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function excelFile(fileName: string): HttpResponse<ArrayBuffer> {
  return new HttpResponse(new TextEncoder().encode('PK fake xlsx').buffer as ArrayBuffer, {
    headers: {
      'Content-Type': XLSX,
      'Content-Disposition': `attachment; filename="${fileName}"`,
    },
  })
}
