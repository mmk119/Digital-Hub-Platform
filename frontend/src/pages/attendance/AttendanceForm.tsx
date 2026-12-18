// Attendance page: edit one class register and save the complete list together.
import { useState, type FormEvent } from 'react'
import { api, ApiError, errorMessage } from '../../api/client'
import { marks, type Day, type Entry, type Mark } from './attendance'

const colors: Record<Mark, string> = {
  Present: 'border-ok bg-ok-tint text-ok',
  Late: 'border-warn bg-warn-tint text-warn',
  Absent: 'border-danger bg-danger-tint text-danger',
  Excused: 'border-brand bg-brand-tint text-brand-dark',
}

type Props = {
  initial: Day
  saving: boolean
  setSaving: (value: boolean) => void
  setDirty: (value: boolean) => void
  reload: () => void
}

export function AttendanceForm({ initial, saving, setSaving, setDirty, reload }: Props) {
  const [day, setDay] = useState(initial)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [conflict, setConflict] = useState(false)
  const { records, mode, dayId, date, cohortId } = day
  const missing = records.filter((row) => !row.status).length
  const needsTime = records.some((row) => row.status === 'Late' && !row.arrivalTime)
  const summary = marks
    .map((mark) => records.filter((row) => row.status === mark).length + ' ' + mark.toLowerCase())
    .join(', ')
  function change(patch: Partial<Day>) {
    setDay({ ...day, ...patch })
    setDirty(true)
    setSaved(false)
    if (!conflict) setError('')
  }
  function update(id: number, patch: Partial<Entry>) {
    change({ records: records.map((row) => (row.traineeId === id ? { ...row, ...patch } : row)) })
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving || missing || needsTime || conflict) return
    const input = {
      date,
      mode,
      records: records.map(({ traineeId, status, arrivalTime }) => ({
        traineeId,
        status,
        arrivalTime,
      })),
    }
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const response =
        dayId === null
          ? await api.post<{ data: Day }>(`/cohorts/${cohortId}/attendance-days`, input)
          : await api.put<{ data: Day }>(`/attendance-days/${dayId}`, input)
      setDay(response.data)
      setDirty(false)
      setSaved(true)
    } catch (err) {
      setError(errorMessage(err))
      setConflict(err instanceof ApiError && err.status === 409)
    } finally {
      setSaving(false)
    }
  }
  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset
        disabled={saving || conflict}
        className="min-w-0 overflow-hidden rounded-2xl border border-line bg-paper"
      >
        <legend className="sr-only">Daily attendance</legend>
        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div>
            <h3 className="text-lg font-bold">
              {records.length} {records.length === 1 ? 'trainee' : 'trainees'}
            </h3>
            <p className="text-sm text-muted">
              {dayId === null ? 'Draft' : 'Saved register · Editable today'}
            </p>
          </div>
          <div role="group" aria-label="Class mode" className="flex rounded-xl bg-paper-2 p-1">
            {(['Onsite', 'Remote'] as const).map((m) => (
              <button
                type="button"
                key={m}
                aria-pressed={mode === m}
                onClick={() => change({ mode: m })}
                className={`min-h-11 rounded-lg px-4 font-semibold ${mode === m ? 'bg-brand text-white' : 'text-muted'}`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-brand px-4 font-semibold text-brand hover:bg-brand-tint"
            onClick={() =>
              change({
                records: records.map((row) =>
                  row.status === 'Excused' ? row : { ...row, status: 'Present', arrivalTime: null },
                ),
              })
            }
          >
            Mark everyone present
          </button>
        </div>
        <p className="border-y border-line bg-page px-5 py-3 text-sm text-muted">
          Approved absences start as Excused. Marking everyone present keeps excused trainees
          unchanged.
        </p>
        <ul className="divide-y divide-line">
          {records.map((row) => (
            <li key={row.traineeId} className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
              <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                <span
                  aria-hidden="true"
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-tint font-bold text-accent-ink"
                >
                  {row.fullName
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((s) => s[0])
                    .join('')}
                </span>
                <span className="break-words font-semibold">{row.fullName}</span>
              </div>
              <div
                role="group"
                aria-label={row.fullName}
                className="grid w-full grid-cols-2 gap-2 sm:w-auto sm:grid-cols-4"
              >
                {marks.map((mark) => (
                  <button
                    type="button"
                    key={mark}
                    aria-pressed={row.status === mark}
                    onClick={() =>
                      update(row.traineeId, {
                        status: mark,
                        arrivalTime: mark === 'Late' ? row.arrivalTime : null,
                      })
                    }
                    className={`min-h-12 rounded-xl border px-3 text-sm font-semibold sm:min-w-24 ${row.status === mark ? colors[mark] : 'border-line text-muted hover:bg-page'}`}
                  >
                    {row.status === mark && <span aria-hidden="true">✓ </span>}
                    {mark}
                  </button>
                ))}
              </div>
              {row.status === 'Late' && (
                <label className="flex w-full flex-wrap items-center justify-end gap-3 text-sm font-semibold">
                  Arrival time <span className="sr-only">for {row.fullName}</span>
                  <input
                    className="input max-w-40"
                    type="time"
                    required
                    value={row.arrivalTime ?? ''}
                    onChange={(e) => update(row.traineeId, { arrivalTime: e.target.value || null })}
                  />
                </label>
              )}
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper p-4 shadow-lg">
        <div aria-live="polite">
          <p className="font-semibold">{summary}</p>
          {missing > 0 && <p className="text-sm text-muted">{missing} unmarked</p>}
          {needsTime && (
            <p className="text-sm text-warn">Enter an arrival time for each late trainee.</p>
          )}
          {saved && <p className="text-sm text-ok">Attendance saved.</p>}
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
        </div>
        {conflict ? (
          <button type="button" onClick={reload} className="font-semibold text-brand">
            Load saved attendance
          </button>
        ) : (
          <button
            disabled={saving || missing > 0 || needsTime}
            type="submit"
            className="min-h-12 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
          >
            {saving ? 'Saving…' : dayId === null ? 'Save attendance' : 'Save changes'}
          </button>
        )}
      </div>
    </form>
  )
}
