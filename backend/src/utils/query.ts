import { HttpError } from '../errors/HttpError'

// Pick the ORDER BY column from an allow list, so it can never come from the user as SQL
export function getSortColumn(sort: string, allowedColumns: Record<string, string>): string {
  if (!Object.hasOwn(allowedColumns, sort)) {
    throw new HttpError(400, 'Invalid sorting field.')
  }

  return allowedColumns[sort]
}
