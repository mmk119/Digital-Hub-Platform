// Grey bars in the shape of the table while it loads, so the page doesn't jump.

interface LoadingRowsProps {
  rows?: number
  columns?: number
  label?: string
}

const WIDTHS = ['80%', '65%', '75%', '60%', '70%']

export function LoadingRows({ rows = 5, columns = 3, label = 'Loading' }: LoadingRowsProps) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid gap-3 border-b border-paper-2 px-4 py-[18px] last:border-b-0"
          style={{ gridTemplateColumns: `2fr repeat(${Math.max(columns - 1, 0)}, 1fr)` }}
        >
          {Array.from({ length: columns }, (_, column) => (
            <span
              key={column}
              className="block h-3.5 animate-pulse rounded-full bg-[#E3E9F2]"
              style={{ width: column === 0 ? WIDTHS[row % WIDTHS.length] : '60%' }}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
