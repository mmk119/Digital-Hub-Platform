// The panel that slides in from the right for forms and details ("Add company", a request).
// On a phone it covers the whole screen.

import { useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useModalFocus } from '../hooks/useModalFocus'
import { CloseIcon } from './icons'

interface SidePanelProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  // The buttons at the bottom, ex: <Button type="submit" form="company-form">Add company</Button>
  footer?: ReactNode
  // Opens from the left (the phone menu uses this)
  side?: 'left' | 'right'
  // wide fits reading, ex: a trainee's CV next to the matching list
  size?: 'default' | 'wide'
}

export function SidePanel({
  open,
  title,
  onClose,
  children,
  footer,
  side = 'right',
  size = 'default',
}: SidePanelProps) {
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  useModalFocus(open, panelRef, onClose)

  if (!open) {
    return null
  }

  return createPortal(
    <div className="fixed inset-0 z-40 flex">
      <div
        className="absolute inset-0 bg-ink/45"
        aria-hidden="true"
        data-testid="side-panel-scrim"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`relative flex h-full w-full flex-col bg-paper shadow-xl ${size === 'wide' ? 'sm:max-w-[640px]' : 'sm:max-w-[440px]'} ${side === 'right' ? 'ml-auto' : 'mr-auto'}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-6 py-4">
          <h2 id={titleId} className="text-xl font-bold text-heading">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-paper hover:bg-paper-2"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap justify-end gap-3 border-t border-line px-6 py-4 max-sm:[&>*]:w-full">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}
