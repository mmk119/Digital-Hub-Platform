// Status filters keep counts visible for the selected cohort.
import { statuses, type Status, type Absence } from './absence'
export function AbsenceTabs({
  status,
  rows,
  onSelect,
}: {
  status: Status
  rows: Absence[]
  onSelect: (status: Status) => void
}) {
  return (
    <div
      role="group"
      aria-label="Request status"
      className="flex flex-wrap gap-2 border-b border-line p-3"
    >
      {statuses.map((s) => (
        <button
          key={s}
          type="button"
          aria-pressed={status === s}
          onClick={() => {
            onSelect(s)
          }}
          className="min-h-11 rounded-control px-3 font-semibold text-muted hover:bg-paper-2 aria-pressed:bg-brand-tint aria-pressed:text-brand"
        >
          {s} <span className="ml-1 tabular-nums">{rows.filter((r) => r.status === s).length}</span>
        </button>
      ))}
    </div>
  )
}
