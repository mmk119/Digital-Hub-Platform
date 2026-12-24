// The top bar search (SCRUM-96): finds pages from the menu and, for staff, real records.
// It waits 250 ms after typing, cancels the old request, and works with the keyboard:
// arrows move, Enter opens, Escape closes.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { SearchIcon } from '../components/icons'
import { menuFor } from './access'
import {
  canSearch,
  resultGroups,
  type SearchGroup,
  type SearchOption,
  type SearchResults,
} from './searchTypes'

const WAIT_MS = 250

// The answer for one search text, so an old answer never shows for new text
interface Remote {
  text: string
  groups: SearchGroup[]
  failed: boolean
}

export function SearchBox({
  className = '',
  onNavigate,
}: {
  className?: string
  onNavigate?: () => void
}) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const inputId = useId()
  const listId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [remote, setRemote] = useState<Remote | null>(null)

  const query = text.trim()
  const staff = user !== null && user.role !== 'Trainee'
  const searchesApi = staff && canSearch(query)

  useEffect(() => {
    if (!searchesApi) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api
        .get<{ data: SearchResults }>('/search', { query: { q: query }, signal: controller.signal })
        .then((answer) =>
          setRemote({ text: query, groups: resultGroups(answer.data), failed: false }),
        )
        .catch(() => {
          if (!controller.signal.aborted) {
            setRemote({ text: query, groups: [], failed: true })
          }
        })
    }, WAIT_MS)

    // Typing again stops the wait, or cancels the request already sent
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query, searchesApi])

  if (!user) {
    return null
  }

  const pages: SearchGroup = {
    title: 'Pages',
    options: query
      ? menuFor(user)
          .filter((page) => page.title.toLowerCase().includes(query.toLowerCase()))
          .map((page) => ({
            key: `page-${page.path}`,
            label: page.title,
            detail: 'Page',
            to: page.path,
          }))
      : [],
  }
  const current = searchesApi && remote?.text === query ? remote : null
  const loading = searchesApi && current === null
  const failed = current?.failed ?? false
  const groups = [pages, ...(current?.groups ?? [])].filter((group) => group.options.length > 0)
  const options = groups.flatMap((group) => group.options)
  // Where each group starts in the list the arrow keys move through
  const starts = groups.map((_, i) =>
    groups.slice(0, i).reduce((sum, group) => sum + group.options.length, 0),
  )
  const showPanel = open && query !== ''

  const optionId = (index: number) => `${listId}-option-${index}`

  function go(option: SearchOption) {
    navigate(option.to)
    setText('')
    setOpen(false)
    setActive(-1)
    onNavigate?.()
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (options.length > 0) {
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive((index) => (index + step + options.length) % options.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = options[active] ?? options[0]
      if (chosen) {
        go(chosen)
      }
    } else if (event.key === 'Escape') {
      if (showPanel) {
        setOpen(false)
      } else {
        setText('')
      }
      setActive(-1)
    }
  }

  // What a screen reader hears, and the line shown when there is nothing to pick
  let message = ''
  if (query) {
    if (options.length > 0) {
      message = `${options.length} ${options.length === 1 ? 'result' : 'results'}`
      if (loading) message += ', searching for more'
    } else if (loading) {
      message = 'Searching'
    } else {
      message = `No results for "${query}"`
    }
  }

  return (
    <div
      ref={boxRef}
      role="search"
      className={className}
      onBlur={(event) => {
        if (!boxRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        Quick search
      </label>
      <span className="pointer-events-none absolute top-[13px] left-[13px] flex text-muted">
        <SearchIcon />
      </span>
      <input
        id={inputId}
        className="input pl-[42px]"
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-activedescendant={showPanel && active >= 0 ? optionId(active) : undefined}
        placeholder={staff ? 'Search trainees, companies or pages' : 'Go to a page, ex: My profile'}
        value={text}
        onFocus={() => setOpen(true)}
        onChange={(event) => {
          setText(event.target.value)
          setOpen(true)
          setActive(-1)
        }}
        onKeyDown={onKeyDown}
      />

      {/* aria-live, not role="status", so the pages keep their own status messages */}
      <p aria-live="polite" className="sr-only">
        {showPanel ? message : ''}
      </p>

      <div
        className={`absolute top-full right-0 left-0 z-30 mt-2 max-h-[70vh] overflow-y-auto rounded-card border border-line bg-paper py-2 shadow-lg ${showPanel ? '' : 'hidden'}`}
      >
        <div id={listId} role="listbox" aria-label="Search results">
          {groups.map((group, groupIndex) => {
            const headingId = `${listId}-${group.title.replace(/\s/g, '-')}`
            return (
              <div key={group.title} role="group" aria-labelledby={headingId} className="py-1">
                <p
                  id={headingId}
                  className="px-4 pt-1 pb-1 text-xs font-bold tracking-wide text-muted"
                >
                  {group.title}
                </p>
                {group.options.map((option, i) => {
                  const index = starts[groupIndex] + i
                  return (
                    <div
                      key={option.key}
                      id={optionId(index)}
                      role="option"
                      aria-selected={index === active}
                      // The focus stays in the box (aria-activedescendant), so options only need -1
                      tabIndex={-1}
                      // Keeps the focus in the box, so the click isn't lost to the blur
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => go(option)}
                      onKeyDown={(event) => event.key === 'Enter' && go(option)}
                      onMouseEnter={() => setActive(index)}
                      className={`flex cursor-pointer flex-col px-4 py-2 ${index === active ? 'bg-brand-tint' : ''}`}
                    >
                      <span className="font-semibold text-ink">{option.label}</span>
                      <span className="text-sm text-muted">{option.detail}</span>
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>

        {loading && (
          <p className="px-4 py-2 text-sm text-muted" aria-hidden="true">
            Searching
          </p>
        )}
        {failed && (
          <p className="px-4 py-2 text-sm text-danger">
            Search isn't working right now. Pages still work.
          </p>
        )}
        {!loading && !failed && options.length === 0 && (
          <p className="px-4 py-2 text-sm text-muted" aria-hidden="true">
            No results for "{query}"
          </p>
        )}
      </div>
    </div>
  )
}
