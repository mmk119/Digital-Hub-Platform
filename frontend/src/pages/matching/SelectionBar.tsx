// The bar at the bottom of the list (SCRUM-35): how many are selected against how many the company
// needs, and the last change with an Undo. It stays in view while the lead scrolls the list.
// SCRUM-36 puts "Send list to employment officer" on its right.

import type { ReactNode } from 'react'
import { selectionNote, type Notice } from './matchingTypes'

const NOTE_TONES = { ok: 'text-ok', warn: 'text-warn', info: 'text-muted' }
const BAR_TONES = { ok: 'bg-ok', warn: 'bg-warn', info: 'bg-brand' }

export function SelectionBar({
  selected,
  needed,
  notice,
  undoBusy,
  onDismiss,
  children,
}: {
  selected: number
  needed: number
  notice: Notice | null
  undoBusy: boolean
  onDismiss: () => void
  children?: ReactNode
}) {
  const note = selectionNote(selected, needed)
  // Full at the number needed; backups don't grow it past the end
  const filled = needed > 0 ? Math.min(selected / needed, 1) : 1

  return (
    <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 rounded-2xl border border-line bg-paper/95 px-4 py-3 shadow-[0_-6px_20px_rgb(31_38_51/0.08)] backdrop-blur-sm sm:px-5">
      <NoticeLine notice={notice} undoBusy={undoBusy} onDismiss={onDismiss} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <p className="text-heading">
            <span className="text-lg font-bold">{selected} selected</span>
            <span className="text-muted">, {needed} needed</span>
          </p>
          <div
            aria-hidden="true"
            className="h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-line"
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ${BAR_TONES[note.tone]}`}
              style={{ width: `${filled * 100}%` }}
            />
          </div>
          <p className={`text-sm font-semibold ${NOTE_TONES[note.tone]}`}>{note.text}</p>
        </div>
        {children}
      </div>
    </div>
  )
}

// One line for the last change: what happened, Undo after a removal, and a close button for errors.
// The live region is always there, so a screen reader reads each new message.
export function NoticeLine({
  notice,
  undoBusy,
  onDismiss,
}: {
  notice: Notice | null
  undoBusy: boolean
  onDismiss: () => void
}) {
  return (
    <div aria-live="polite" className="empty:hidden">
      {notice && (
        <div
          key={notice.id}
          role={notice.tone === 'error' ? 'alert' : undefined}
          className={`flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-control px-3 py-2 text-[15px] font-semibold ${
            notice.tone === 'error'
              ? 'bg-danger-tint text-danger'
              : notice.tone === 'ok'
                ? 'bg-ok-tint text-ok'
                : 'bg-paper-2 text-ink'
          }`}
        >
          <span className="[overflow-wrap:anywhere]">{notice.text}</span>
          {notice.undo ? (
            <button
              type="button"
              disabled={undoBusy}
              onClick={notice.undo}
              className="min-h-11 cursor-pointer rounded-control px-3 font-bold text-brand underline-offset-4 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              Undo
            </button>
          ) : (
            notice.tone === 'error' && (
              <button
                type="button"
                onClick={onDismiss}
                className="min-h-11 cursor-pointer rounded-control px-3 text-danger underline-offset-4 hover:underline"
              >
                Close <span className="sr-only">this message</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  )
}
