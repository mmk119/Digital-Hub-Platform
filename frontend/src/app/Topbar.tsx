import { useEffect, useId, useRef, useState } from 'react'
import { BellIcon, MenuIcon } from '../components/icons'
import { SearchBox } from './SearchBox'

interface TopbarProps {
  title: string
  onOpenMenu: () => void
}

// Page title, the search box, and notifications.
export function Topbar({ title, onOpenMenu }: TopbarProps) {
  return (
    <header className="flex min-h-[72px] flex-wrap items-center gap-4 border-b border-line bg-page px-4 py-3 md:px-8">
      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Open menu"
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-paper md:hidden"
      >
        <MenuIcon />
      </button>

      <h1 className="min-w-0 flex-[1_1_200px] text-2xl leading-tight font-bold text-heading">
        {title}
      </h1>

      <SearchBox className="relative hidden min-w-[220px] flex-[0_1_380px] md:block" />

      <Notifications />
    </header>
  )
}

// The release has no notifications yet, so the bell says so instead of showing a fake count
function Notifications() {
  const [open, setOpen] = useState(false)
  const boxRef = useRef<HTMLDivElement>(null)
  const panelId = useId()

  useEffect(() => {
    if (!open) {
      return
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    function onClick(event: MouseEvent) {
      if (!boxRef.current?.contains(event.target as Node)) {
        setOpen(false)
      }
    }

    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onClick)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onClick)
    }
  }, [open])

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        aria-label="Notifications"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex size-11 cursor-pointer items-center justify-center rounded-control border border-line-strong bg-paper hover:bg-paper-2"
      >
        <BellIcon />
      </button>
      {open && (
        <div
          id={panelId}
          className="absolute top-full right-0 z-30 mt-2 w-72 rounded-card border border-line bg-paper p-5 shadow-lg"
        >
          <p className="font-bold text-heading">You're all caught up</p>
          <p className="mt-1 text-sm text-muted">
            New absence requests and company answers will show here.
          </p>
        </div>
      )}
    </div>
  )
}
