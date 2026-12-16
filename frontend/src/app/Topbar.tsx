import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { useAuth } from '../auth/AuthContext'
import { BellIcon, MenuIcon, SearchIcon } from '../components/icons'
import { menuFor } from './access'

interface TopbarProps {
  title: string
  onOpenMenu: () => void
}

// Page title, a box to jump to any page, and notifications.
export function Topbar({ title, onOpenMenu }: TopbarProps) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const searchId = useId()
  const listId = useId()
  const [query, setQuery] = useState('')
  const [notFound, setNotFound] = useState(false)
  const pages = user ? menuFor(user) : []

  function onSearch(event: FormEvent) {
    event.preventDefault()
    const text = query.trim().toLowerCase()
    const match = pages.find((page) => page.title.toLowerCase().includes(text))

    if (text && match) {
      navigate(match.path)
      setQuery('')
      setNotFound(false)
    } else {
      setNotFound(text.length > 0)
    }
  }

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

      <form
        role="search"
        onSubmit={onSearch}
        className="relative hidden min-w-[220px] flex-[0_1_380px] md:block"
      >
        <label className="sr-only" htmlFor={searchId}>
          Go to a page
        </label>
        <span className="pointer-events-none absolute top-[13px] left-[13px] flex text-muted">
          <SearchIcon />
        </span>
        <input
          id={searchId}
          className="input pl-[42px]"
          type="search"
          list={listId}
          placeholder="Go to a page, ex: Companies"
          value={query}
          aria-invalid={notFound || undefined}
          onChange={(event) => {
            setQuery(event.target.value)
            setNotFound(false)
          }}
        />
        <datalist id={listId}>
          {pages.map((page) => (
            <option key={page.path} value={page.title}>
              {page.title}
            </option>
          ))}
        </datalist>
        {notFound && (
          <p
            role="alert"
            className="absolute top-full left-0 mt-1 text-sm font-semibold text-danger"
          >
            No page called "{query}" in your menu.
          </p>
        )}
      </form>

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
