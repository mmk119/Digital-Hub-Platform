// "Add a trainee" (SCRUM-35): the lead finds anyone the AI missed, by name or skill, and adds them.
// Opening it with nothing typed shows the best trainees not on the list yet. It waits 250 ms after
// typing, cancels the old request, and works with the keyboard: arrows move, Enter adds,
// Escape closes. The focus stays in the box, so the lead can add several in a row.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { api } from '../../api/client'
import { Spinner } from '../../components'
import { SearchIcon } from '../../components/icons'
import { priorityLine, skillsJdFirst, type AddableList, type AddableTrainee } from './matchingTypes'

const WAIT_MS = 250
// JD skills shown on each option; the CV panel shows the rest
const SHOWN_SKILLS = 3

// The answer for one search, so an old answer never shows for new text or a changed list
interface Found {
  key: string
  list: AddableList | null
  failed: boolean
}

export function AddTraineeSearch({
  requestId,
  version,
  disabled,
  onAdd,
  minRate,
}: {
  requestId: number
  // The center's minimum, sent with the list, for the low attendance flag
  minRate: number
  // Changes after every edit of the list, so trainees just added drop out of the results
  version: number
  // A run or another change is being saved
  disabled: boolean
  // Resolves true when the trainee was added
  onAdd: (trainee: AddableTrainee) => Promise<boolean>
}) {
  const inputId = useId()
  const listId = useId()
  const hintId = useId()
  const boxRef = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [found, setFound] = useState<Found | null>(null)
  const [adding, setAdding] = useState<AddableTrainee | null>(null)

  const query = text.trim()
  const key = `${requestId}|${version}|${query}`

  useEffect(() => {
    if (!open) {
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      api
        .get<{ data: AddableList }>(`/hiring-requests/${requestId}/trainees`, {
          query: { search: query },
          signal: controller.signal,
        })
        .then((answer) => setFound({ key, list: answer.data, failed: false }))
        .catch(() => {
          if (!controller.signal.aborted) {
            setFound({ key, list: null, failed: true })
          }
        })
    }, WAIT_MS)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [open, key, query, requestId])

  const current = found?.key === key ? found : null
  const loading = open && current === null
  const trainees = current?.list?.trainees ?? []
  const total = current?.list?.total ?? 0
  const optionId = (index: number) => `${listId}-option-${index}`

  async function add(trainee: AddableTrainee) {
    if (adding || disabled) return
    setAdding(trainee)
    const added = await onAdd(trainee)
    setAdding(null)
    if (added) {
      setText('')
      setOpen(false)
      setActive(-1)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setOpen(true)
      if (trainees.length > 0) {
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive((index) => (index + step + trainees.length) % trainees.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      // Enter adds only the one the arrows chose, never a guess
      const chosen = trainees[active]
      if (open && chosen) {
        void add(chosen)
      }
    } else if (event.key === 'Escape') {
      if (open) {
        setOpen(false)
      } else {
        setText('')
      }
      setActive(-1)
    }
  }

  // What a screen reader hears when the results change
  let message = ''
  if (open) {
    if (adding) message = `Adding ${adding.fullName}`
    else if (loading) message = 'Searching'
    else if (current?.failed) message = "The trainees couldn't load. Try again."
    else if (trainees.length === 0)
      message = query
        ? `Nobody to add for "${query}"`
        : 'Everyone who can be matched is on the list'
    else message = `${total} ${total === 1 ? 'trainee' : 'trainees'} to add`
  }

  return (
    <div
      ref={boxRef}
      className="relative"
      onBlur={(event) => {
        if (!boxRef.current?.contains(event.relatedTarget as Node | null)) {
          setOpen(false)
        }
      }}
    >
      <label htmlFor={inputId} className="mb-1.5 block text-sm font-semibold text-heading">
        Add a trainee
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-[13px] left-[13px] flex text-muted">
          {adding ? <Spinner /> : <SearchIcon />}
        </span>
        <input
          id={inputId}
          className="input pl-[42px]"
          type="text"
          role="combobox"
          autoComplete="off"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={listId}
          aria-describedby={hintId}
          aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
          placeholder="Search by name or skill, ex: React"
          maxLength={100}
          value={text}
          disabled={disabled && !adding}
          readOnly={adding !== null}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onKeyDown={onKeyDown}
        />
        <div
          className={`absolute top-full right-0 left-0 z-30 mt-2 max-h-[min(26rem,60vh)] overflow-y-auto rounded-card border border-line bg-paper py-2 shadow-lg ${open ? '' : 'hidden'}`}
        >
          {!loading && !current?.failed && trainees.length > 0 && (
            <p className="px-4 pt-1 pb-2 text-xs font-bold tracking-wide text-muted">
              {query
                ? `${total} ${total === 1 ? 'match' : 'matches'}${total > trainees.length ? `, the best ${trainees.length} shown` : ''}`
                : `Best fits not on the list${total > trainees.length ? ` (${trainees.length} of ${total}, type to narrow)` : ''}`}
            </p>
          )}

          <div id={listId} role="listbox" aria-label="Trainees to add">
            {trainees.map((trainee, index) => (
              <Option
                key={trainee.traineeId}
                id={optionId(index)}
                trainee={trainee}
                active={index === active}
                adding={adding?.traineeId === trainee.traineeId}
                onPick={() => void add(trainee)}
                onHover={() => setActive(index)}
                minRate={minRate}
              />
            ))}
          </div>

          {loading && (
            <p className="flex items-center gap-2 px-4 py-2 text-sm text-muted" aria-hidden="true">
              <Spinner /> Searching
            </p>
          )}
          {current?.failed && (
            <p className="px-4 py-2 text-sm text-danger" aria-hidden="true">
              The trainees couldn't load. Type again to retry.
            </p>
          )}
          {!loading && !current?.failed && trainees.length === 0 && (
            <p className="px-4 py-2 text-sm text-muted" aria-hidden="true">
              {query
                ? `Nobody to add for "${query}". Try another name or skill.`
                : 'Everyone who can be matched is already on the list.'}
            </p>
          )}
        </div>
      </div>
      <p id={hintId} className="mt-1 text-sm text-muted">
        Anyone you add joins the list as "Added by lead". The AI never sees their name.
      </p>

      {/* aria-live, not role="status", so the page keeps its own status messages */}
      <p aria-live="polite" className="sr-only">
        {message}
      </p>
    </div>
  )
}

function Option({
  id,
  trainee,
  active,
  adding,
  onPick,
  onHover,
  minRate,
}: {
  id: string
  trainee: AddableTrainee
  minRate: number
  active: boolean
  adding: boolean
  onPick: () => void
  onHover: () => void
}) {
  const low = trainee.attendanceRate !== null && trainee.attendanceRate < minRate
  const skills = skillsJdFirst(trainee.skills, trainee.jdSkills).slice(0, SHOWN_SKILLS)
  const inJd = new Set(trainee.jdSkills.map((skill) => skill.toLowerCase()))

  return (
    <div
      id={id}
      role="option"
      aria-selected={active}
      // The focus stays in the box (aria-activedescendant), so options only need -1
      tabIndex={-1}
      // Keeps the focus in the box, so the click isn't lost to the blur
      onMouseDown={(event) => event.preventDefault()}
      onClick={onPick}
      onKeyDown={(event) => event.key === 'Enter' && onPick()}
      onMouseEnter={onHover}
      className={`flex cursor-pointer items-start gap-3 px-4 py-2.5 ${active ? 'bg-brand-tint' : ''}`}
    >
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-ink [overflow-wrap:anywhere]">{trainee.fullName}</p>
        <p className="text-sm text-muted">
          Cohort {trainee.cohortNumber ?? '?'}
          {trainee.trackName ? `, ${trainee.trackName}` : ''}
          {' · '}
          {priorityLine(trainee)}
          {' · '}
          <span className={low ? 'font-semibold text-danger' : ''}>
            {trainee.attendanceRate === null
              ? 'no attendance yet'
              : `${trainee.attendanceRate}% attendance`}
          </span>
        </p>
        {skills.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-1">
            {skills.map((skill) => (
              <span
                key={skill}
                className={`rounded-full px-2 py-0.5 text-xs ${inJd.has(skill.toLowerCase()) ? 'bg-paper font-semibold text-brand-dark ring-1 ring-brand/30' : 'bg-paper-2 text-muted'}`}
              >
                {skill}
              </span>
            ))}
          </p>
        )}
      </div>
      <span
        aria-hidden="true"
        className={`mt-0.5 flex-none rounded-full px-3 py-1 text-sm font-semibold ${active ? 'bg-brand text-white' : 'text-brand'}`}
      >
        {adding ? 'Adding' : 'Add'}
      </span>
    </div>
  )
}
