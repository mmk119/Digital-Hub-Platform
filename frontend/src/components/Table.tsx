// One table for every list. On a phone each row becomes a card, so nothing scrolls sideways.
// It also shows the loading, error and empty states, so every page handles them the same way.

import type { ReactNode } from 'react'
import { EmptyState } from './EmptyState'
import { ErrorState } from './ErrorState'
import { LoadingRows } from './LoadingRows'

export interface Column<T> {
  key: string
  header: string
  // What to show in the cell; by default row[key]
  render?: (row: T) => ReactNode
  align?: 'left' | 'right'
  // Hide the label on phone cards (ex: the name, already the card title)
  hideLabelOnCard?: boolean
}

interface TableProps<T> {
  // Read by screen readers, ex: "Trainees in Cohort 4"
  caption: string
  columns: Column<T>[]
  rows: T[] | undefined
  rowKey: (row: T) => string | number
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  // Shown when rows is empty
  empty?: { title: string; message?: string; action?: ReactNode }
  // Makes the first cell a button that opens the row (ex: a side panel)
  onRowClick?: (row: T) => void
}

function cellValue<T>(row: T, column: Column<T>): ReactNode {
  if (column.render) {
    return column.render(row)
  }
  const value = (row as Record<string, unknown>)[column.key]
  return value === null || value === undefined ? '' : String(value)
}

export function Table<T>({
  caption,
  columns,
  rows,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  empty = { title: 'Nothing here yet' },
  onRowClick,
}: TableProps<T>) {
  const header = (
    <div
      className="hidden gap-3 border-b border-line bg-paper-2 px-4 py-3 text-sm font-semibold md:grid"
      style={{ gridTemplateColumns: `2fr repeat(${Math.max(columns.length - 1, 0)}, 1fr)` }}
      aria-hidden="true"
    >
      {columns.map((column) => (
        <span key={column.key} className={column.align === 'right' ? 'text-right' : ''}>
          {column.header}
        </span>
      ))}
    </div>
  )

  // While loading, failing or empty, show the header and the state inside the same card
  if (loading || error || !rows || rows.length === 0) {
    return (
      <div className="overflow-hidden rounded-card border border-line bg-paper">
        {header}
        {loading ? (
          <LoadingRows columns={Math.min(columns.length, 5)} label={`Loading ${caption}`} />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : (
          <EmptyState {...empty} />
        )}
      </div>
    )
  }

  const firstCell = (row: T) =>
    onRowClick ? (
      <button
        type="button"
        onClick={() => onRowClick(row)}
        className="cursor-pointer text-left font-semibold text-brand underline-offset-2 hover:underline"
      >
        {cellValue(row, columns[0])}
      </button>
    ) : (
      cellValue(row, columns[0])
    )

  return (
    <>
      {/* Tablet and desktop */}
      <div className="hidden overflow-x-auto rounded-card border border-line bg-paper md:block">
        <table className="w-full border-separate border-spacing-0 text-[15px]">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={`sticky top-0 border-b border-line bg-paper-2 px-4 py-3 text-sm font-semibold ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="group">
                {columns.map((column, index) => {
                  const Cell = index === 0 ? 'th' : 'td'
                  return (
                    <Cell
                      key={column.key}
                      scope={index === 0 ? 'row' : undefined}
                      className={`border-b border-line px-4 py-3 align-middle group-last:border-b-0 group-hover:bg-[#F8FAFE] ${index === 0 ? 'font-semibold' : 'font-normal'} ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {index === 0 ? firstCell(row) : cellValue(row, column)}
                    </Cell>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phone: one card per row */}
      <ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="rounded-card border border-line bg-paper p-4">
            <div className="text-base font-bold">{firstCell(row)}</div>
            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {columns.slice(1).map((column) =>
                column.hideLabelOnCard ? (
                  <dd key={column.key} className="col-span-2">
                    {cellValue(row, column)}
                  </dd>
                ) : (
                  <div key={column.key} className="contents">
                    <dt className="text-muted">{column.header}</dt>
                    <dd>{cellValue(row, column)}</dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}
