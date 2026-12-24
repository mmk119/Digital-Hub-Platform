// The form to create a cohort, or to change its number, track, dates or status, on its own page. Director only.

import { useId, useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, Field, FormPage, statusLabel } from '../../components'
import { useApi } from '../../hooks/useApi'
import {
  COHORT_STATUSES,
  cohortName,
  cohortTracks,
  DEFAULT_TRACK,
  type Cohort,
  type CohortDetail,
  type CohortStatus,
  type Track,
} from './cohortTypes'

interface CohortFormProps {
  // null to create a new cohort
  cohort: Cohort | CohortDetail | null
  // The number the new cohort most likely gets, ex: 6 after Cohort 5
  suggestedNumber?: number
  onClose: () => void
  // Called with the saved cohort
  onSaved: (cohort: Cohort) => void
}

export function CohortForm({ cohort, suggestedNumber, onClose, onSaved }: CohortFormProps) {
  const formId = useId()
  const isNew = cohort === null

  const [cohortNumber, setCohortNumber] = useState(
    String(cohort?.cohortNumber ?? suggestedNumber ?? ''),
  )
  const [trackId, setTrackId] = useState(String(cohort?.trackId ?? DEFAULT_TRACK.trackId))
  const [startDate, setStartDate] = useState(cohort?.startDate ?? '')
  const [endDate, setEndDate] = useState(cohort?.endDate ?? '')
  const [status, setStatus] = useState<CohortStatus>(cohort?.status ?? 'Upcoming')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const tracks = useApi((signal) => api.get<{ data: Track[] }>('/tracks', { signal }), [])
  const trackOptions = cohortTracks(tracks.data?.data)

  // Every trainee's track comes from their cohort, so the server refuses a change once it has any
  const trackLocked =
    cohort !== null && ('trainees' in cohort ? cohort.trainees.length > 0 : cohort.traineeCount > 0)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setFieldErrors({})

    // An empty box goes as null, so the server's message says what's missing
    const number = cohortNumber.trim() === '' ? null : Number(cohortNumber)
    const body = { cohortNumber: number, trackId: Number(trackId), startDate, endDate, status }

    try {
      const response = isNew
        ? await api.post<{ data: Cohort }>('/cohorts', body)
        : await api.put<{ data: Cohort }>(`/cohorts/${cohort.cohortId}`, body)
      onSaved(response.data)
    } catch (caught) {
      const fields = fieldErrorsOf(caught)
      setError(
        Object.keys(fields).length ? 'Check the fields marked in red.' : errorMessage(caught),
      )
      setFieldErrors(fields)
      setSaving(false)
    }
  }

  return (
    <FormPage
      title={isNew ? 'Create cohort' : `Edit ${cohortName(cohort)}`}
      back={
        isNew
          ? { to: '/cohorts', label: 'Cohorts' }
          : { to: `/cohorts/${cohort.cohortId}`, label: cohortName(cohort) }
      }
      heading={isNew ? undefined : cohortName(cohort)}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {isNew ? 'Create cohort' : 'Save changes'}
          </Button>
        </>
      }
    >
      <form id={formId} className="flex flex-col gap-5" noValidate onSubmit={save}>
        <fieldset disabled={saving} className="flex flex-col gap-4">
          <Field
            label="Cohort number"
            error={fieldErrors.cohortNumber}
            hint="The cohort is called by its number, ex: Cohort 6."
          >
            {(props) => (
              <input
                id={props.id}
                type="number"
                inputMode="numeric"
                min={1}
                className="input"
                value={cohortNumber}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setCohortNumber(event.target.value)}
              />
            )}
          </Field>

          <Field
            label="Track"
            error={fieldErrors.trackId}
            hint={
              trackLocked
                ? "The track can't change once a cohort has trainees."
                : 'Every trainee in the cohort studies this track.'
            }
          >
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={trackId}
                disabled={trackLocked}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setTrackId(event.target.value)}
              >
                {trackOptions.map((track) => (
                  <option key={track.trackId} value={track.trackId}>
                    {track.trackName}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Start date" error={fieldErrors.startDate}>
              {(props) => (
                <input
                  id={props.id}
                  type="date"
                  className="input"
                  value={startDate}
                  aria-describedby={props.describedBy}
                  aria-invalid={props.invalid}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              )}
            </Field>
            <Field label="End date" error={fieldErrors.endDate}>
              {(props) => (
                <input
                  id={props.id}
                  type="date"
                  className="input"
                  value={endDate}
                  aria-describedby={props.describedBy}
                  aria-invalid={props.invalid}
                  onChange={(event) => setEndDate(event.target.value)}
                />
              )}
            </Field>
          </div>

          <Field label="Status" error={fieldErrors.status}>
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={status}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setStatus(event.target.value as CohortStatus)}
              >
                {COHORT_STATUSES.map((option) => (
                  <option key={option} value={option}>
                    {statusLabel(option)}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {isNew && (
            <p className="rounded-control bg-paper-2 px-4 py-3 text-sm text-muted">
              You can create a cohort before any trainees are accepted. Assign its staff next.
            </p>
          )}
        </fieldset>

        {error && (
          <p
            role="alert"
            className="rounded-control bg-danger-tint px-4 py-3 font-semibold text-danger"
          >
            {error}
          </p>
        )}
      </form>
    </FormPage>
  )
}
