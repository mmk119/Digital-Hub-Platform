// Asks before something that is hard to undo ("Turn off account", "Send list").
// The buttons say what happens, ex: "Send list" and "Keep editing".

import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useModalFocus } from '../hooks/useModalFocus'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  // While the request runs: the confirm button spins and both are blocked
  loading?: boolean
  // Shown under the message if the action failed
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  loading = false,
  error = null,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const bodyId = useId()
  useModalFocus(open, dialogRef, () => {
    if (!loading) {
      onCancel()
    }
  })

  if (!open) {
    return null
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-6">
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={children ? bodyId : undefined}
        tabIndex={-1}
        className="flex w-full max-w-[480px] flex-col gap-4 rounded-[20px] border border-line bg-paper p-7"
      >
        <h2 id={titleId} className="text-xl font-bold text-heading">
          {title}
        </h2>
        {children && (
          <div id={bodyId} className="text-[15px] text-ink">
            {children}
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-3 max-sm:[&>*]:w-full">
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
