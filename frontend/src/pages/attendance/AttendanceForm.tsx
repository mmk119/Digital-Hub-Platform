// Attendance page: edit one class register and save the complete list together.
// react-hook-form keeps the values and knows what changed, so "Save changes" only works when
// something really changed, and each changed trainee's row is marked. Zod checks the rules.
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm, useWatch, type Control } from 'react-hook-form'
import { api, ApiError, errorMessage } from '../../api/client'
import {
  attendanceForm,
  lateBy,
  nowInBeirut,
  type AttendanceValues,
  type CheckedAttendance,
} from './attendanceRules'
import { choices, marks, type Day, type Entry, type Mark } from './attendance'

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

// "1h 30m late" next to the arrival time, read while the trainer types (SCRUM-98)
function LateBy({ control, index }: { control: Control<AttendanceValues>; index: number }) {
  const arrivalTime = useWatch({ control, name: `records.${index}.arrivalTime` })
  const late = lateBy(arrivalTime)
  return late ? <span className="text-sm font-semibold text-warn">{late} late</span> : null
}

// A trainee on approved leave has no buttons, only their mark (rarely one saved before the approval)
function LockedMark({ trainee }: { trainee: Entry }) {
  const { status, arrivalTime } = trainee
  const text =
    status === 'Excused'
      ? 'Excused, leave approved'
      : `${status}${status === 'Late' && arrivalTime ? ` at ${arrivalTime}` : ''}, marked before the leave was approved`
  return (
    <p
      className={`rounded-xl border px-4 py-3 text-sm font-semibold ${status === 'Excused' ? colors.Excused : 'border-line bg-page text-muted'}`}
    >
      {text}
    </p>
  )
}

// What the form edits: the class mode and each trainee's mark and arrival time
function valuesOf(day: Day): AttendanceValues {
  return {
    mode: day.mode,
    records: day.records.map(({ traineeId, status, arrivalTime }) => ({
      traineeId,
      status,
      arrivalTime,
    })),
  }
}

export function AttendanceForm({ initial, saving, setSaving, setDirty, reload }: Props) {
  const [day, setDay] = useState(initial)
  const [error, setBanner] = useState('')
  const [saved, setSaved] = useState(false)
  const [conflict, setConflict] = useState(false)
  const { dayId, date, cohortId } = day

  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    setFocus,
    setError: setRowError,
    formState,
  } = useForm<AttendanceValues, unknown, CheckedAttendance>({
    defaultValues: valuesOf(initial),
    resolver: zodResolver(attendanceForm),
    mode: 'onChange',
  })
  const { isDirty, dirtyFields, errors } = formState
  const mode = useWatch({ control, name: 'mode' })
  const records = useWatch({ control, name: 'records' })

  const missing = records.filter((row) => !row.status).length
  const needsTime = records.some((row) => row.status === 'Late' && !row.arrivalTime)
  const summary = marks
    .map((mark) => records.filter((row) => row.status === mark).length + ' ' + mark.toLowerCase())
    .join(', ')
  // A saved register with nothing changed has nothing to save
  const nothingToSave = dayId !== null && !isDirty

  // The page asks before leaving when there are changes
  useEffect(() => setDirty(isDirty), [isDirty, setDirty])

  function changed() {
    setSaved(false)
    if (!conflict) setBanner('')
  }

  function setMode(value: AttendanceValues['mode']) {
    setValue('mode', value, { shouldDirty: true, shouldValidate: true })
    changed()
  }

  function mark(index: number, status: Mark) {
    const row = getValues(`records.${index}`)
    // Late starts at the time it is now, and the cursor goes to the box to fix it if needed
    const arrivalTime = status === 'Late' ? (row.arrivalTime ?? nowInBeirut()) : null
    setValue(`records.${index}.status`, status, { shouldDirty: true, shouldValidate: true })
    setValue(`records.${index}.arrivalTime`, arrivalTime, {
      shouldDirty: true,
      shouldValidate: true,
    })
    // The time box only exists after this render, so the cursor moves right after it
    if (status === 'Late') window.setTimeout(() => setFocus(`records.${index}.arrivalTime`))
    changed()
  }

  function markEveryonePresent() {
    // Trainees on approved leave are locked, so they stay as they are
    getValues('records').forEach((_row, index) => {
      if (!day.records[index].approvedLeave) mark(index, 'Present')
    })
  }

  async function save(values: CheckedAttendance) {
    if (saving || conflict || nothingToSave) return
    setSaving(true)
    setBanner('')
    setSaved(false)
    try {
      const input = { date, ...values }
      const response =
        dayId === null
          ? await api.post<{ data: Day }>(`/cohorts/${cohortId}/attendance-days`, input)
          : await api.put<{ data: Day }>(`/attendance-days/${dayId}`, input)
      setDay(response.data)
      // The saved register is the new starting point: no changes, no marked rows
      reset(valuesOf(response.data))
      setSaved(true)
    } catch (err) {
      setBanner(errorMessage(err))
      setConflict(err instanceof ApiError && err.status === 409)
      // A refused mark goes on its own row too, ex: "records.2.status"
      if (err instanceof ApiError && err.status === 400) {
        for (const { field, message } of err.details) {
          const row = /^records\.(\d+)\.status$/.exec(field)
          if (row) setRowError(`records.${Number(row[1])}.status`, { type: 'server', message })
        }
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit(save)} noValidate className="space-y-4">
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
                onClick={() => setMode(m)}
                className={`min-h-11 rounded-lg px-4 font-semibold ${mode === m ? 'bg-brand text-white' : 'text-muted'}`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="min-h-11 rounded-xl border border-brand px-4 font-semibold text-brand hover:bg-brand-tint"
            onClick={markEveryonePresent}
          >
            Mark everyone present
          </button>
        </div>
        <p className="border-y border-line bg-page px-5 py-3 text-sm text-muted">
          Excused comes only from an approved absence request, so those trainees are locked. Marking
          everyone present keeps them as they are.
        </p>
        <ul className="flex flex-col gap-1 p-2">
          {day.records.map((trainee, index) => {
            const row = records[index]
            // On a saved register, a real change is marked: back to the saved mark, it goes away.
            // A draft is all new, so there only the row being worked on stands out.
            const edited = dayId !== null && Boolean(dirtyFields.records?.[index])
            const timeError = errors.records?.[index]?.arrivalTime?.message
            // Only the server's answer is shown here; an empty mark is counted at the bottom
            const statusError = errors.records?.[index]?.status
            const rowError = statusError?.type === 'server' ? statusError.message : undefined
            const locked = trainee.approvedLeave
            return (
              <li
                key={trainee.traineeId}
                className={`flex flex-wrap items-center gap-3 rounded-xl border-2 px-3 py-3 transition-colors focus-within:border-brand focus-within:bg-brand-tint/40 sm:px-4 ${edited ? 'border-brand/50' : 'border-transparent'}`}
              >
                <div className="flex min-w-0 flex-1 basis-52 items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-tint font-bold text-accent-ink"
                  >
                    {trainee.fullName
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((s) => s[0])
                      .join('')}
                  </span>
                  <span className="break-words font-semibold">{trainee.fullName}</span>
                  {edited && <span className="text-sm font-semibold text-brand">Changed</span>}
                </div>
                {locked ? (
                  <LockedMark trainee={trainee} />
                ) : (
                  <div
                    role="group"
                    aria-label={trainee.fullName}
                    className="grid w-full grid-cols-3 gap-2 sm:w-auto"
                  >
                    {choices.map((option) => (
                      <button
                        type="button"
                        key={option}
                        aria-pressed={row.status === option}
                        onClick={() => mark(index, option)}
                        className={`min-h-12 rounded-xl border px-3 text-sm font-semibold sm:min-w-24 ${row.status === option ? colors[option] : 'border-line bg-paper text-muted hover:bg-page'}`}
                      >
                        {row.status === option && <span aria-hidden="true">✓ </span>}
                        {option}
                      </button>
                    ))}
                  </div>
                )}
                {!locked && row.status === 'Late' && (
                  <div className="flex w-full flex-wrap items-center justify-end gap-3">
                    <label className="flex shrink-0 items-center gap-3 whitespace-nowrap text-sm font-semibold">
                      Arrival time <span className="sr-only">for {trainee.fullName}</span>
                      <input
                        className="input max-w-40"
                        type="time"
                        aria-invalid={timeError ? true : undefined}
                        {...register(`records.${index}.arrivalTime`, {
                          setValueAs: (value: string) => value || null,
                          onChange: changed,
                        })}
                      />
                    </label>
                    <LateBy control={control} index={index} />
                    {timeError && (
                      <span className="w-full text-right text-sm text-danger">{timeError}</span>
                    )}
                  </div>
                )}
                {!locked && row.status === 'Excused' && !rowError && (
                  <p className="w-full text-sm text-muted">
                    Excused needs an approved absence request. Pick Present, Late or Absent.
                  </p>
                )}
                {rowError && (
                  <p role="alert" className="w-full text-sm font-semibold text-danger">
                    {rowError}
                  </p>
                )}
              </li>
            )
          })}
        </ul>
      </fieldset>
      <div className="sticky bottom-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-paper p-4 shadow-lg">
        <div aria-live="polite">
          <p className="font-semibold">{summary}</p>
          {missing > 0 && <p className="text-sm text-muted">{missing} unmarked</p>}
          {needsTime && (
            <p className="text-sm text-warn">Enter an arrival time for each late trainee.</p>
          )}
          {nothingToSave && !saved && <p className="text-sm text-muted">No changes to save.</p>}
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
            disabled={saving || missing > 0 || needsTime || nothingToSave}
            type="submit"
            className="min-h-12 rounded-xl bg-brand px-5 font-semibold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-brand/45 disabled:hover:bg-brand/45"
          >
            {saving ? 'Saving…' : dayId === null ? 'Save attendance' : 'Save changes'}
          </button>
        )}
      </div>
    </form>
  )
}
