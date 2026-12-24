// A form on its own page ("Create staff account", "Add company"), so it has its own address.
// The way back, the form in one card, and the buttons at the bottom (they stay in view on a phone).
// Leaving with unsaved changes asks first; leaving after a save goes straight through.

import { useEffect, useState, type ReactNode } from 'react'
import { Link, useBlocker } from 'react-router'
import { isSavedState } from './savedState'
import { ConfirmDialog } from './ConfirmDialog'

interface FormPageProps {
  // What the form does, ex: "Create staff account". It names the card for screen readers.
  title: string
  // The page this form belongs to, ex: { to: '/staff', label: 'Staff accounts' }
  back: { to: string; label: string }
  // The record being changed, shown at the top of the card, ex: "Cohort 4"
  heading?: string
  // One line under the heading, ex: what happens after saving
  description?: ReactNode
  children: ReactNode
  // The buttons, ex: <Button type="submit" form={formId}>Create cohort</Button>
  footer?: ReactNode
}

export function FormPage({ title, back, heading, description, children, footer }: FormPageProps) {
  // Any typing or picking inside the card counts as a change
  const [dirty, setDirty] = useState(false)

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty &&
      currentLocation.pathname !== nextLocation.pathname &&
      !isSavedState(nextLocation.state),
  )

  // Closing the tab or refreshing with changes gets the browser's own question
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link to={back.to} className="text-brand underline-offset-2 hover:underline">
          {back.label}
        </Link>
        {' / '}
        <span aria-current="page">{title}</span>
      </nav>

      <section
        aria-label={title}
        className="flex flex-col rounded-card border border-line bg-paper"
        onChangeCapture={() => setDirty(true)}
      >
        {(heading || description) && (
          <header className="flex flex-col gap-1 border-b border-line px-5 py-5 sm:px-8">
            {heading && <h2 className="text-xl font-bold text-heading">{heading}</h2>}
            {description && <div className="text-[15px] text-muted">{description}</div>}
          </header>
        )}

        <div className="flex flex-col gap-5 px-5 py-6 sm:px-8">{children}</div>

        {footer && (
          <div className="flex flex-wrap justify-end gap-3 rounded-b-card border-t border-line bg-paper px-5 py-4 max-sm:sticky max-sm:bottom-0 sm:px-8 max-sm:[&>*]:w-full">
            {footer}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title="Discard your changes?"
        confirmLabel="Discard changes"
        cancelLabel="Keep editing"
        danger
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        What you entered on this page isn't saved yet.
      </ConfirmDialog>
    </div>
  )
}
