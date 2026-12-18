// The side panel to create a cohort, or to change its number, dates or status. Director only.

import { useId, useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, Field, SidePanel, statusLabel } from '../../components'
import { COHORT_STATUSES, cohortName, type Cohort, type CohortStatus } from './cohortTypes'

interface CohortFormPanelProps {
  // null to create a new cohort
  cohort: Cohort | null
  // The number the new cohort most likely gets, ex: 6 after Cohort 5
  suggestedNumber?: number
  onClose: () => void
  // Called with the saved cohort
  onSaved: (cohort: Cohort) => void
}

export function CohortFormPanel({
  cohort,
  suggestedNumber,
  onClose,
  onSaved,
}: CohortFormPanelProps) {
  const formId = useId()
  const isNew = cohort === null

  const [cohortNumber, setCohortNumber] = useState(
    String(cohort?.cohortNumber ?? suggestedNumber ?? ''),
  )
  const [startDate, setStartDate] = useState(cohort?.startDate ?? '')
  const [endDate, setEndDate] = useState(cohort?.endDate ?? '')
  const [status, setStatus] = useState<CohortStatus>(cohort?.status ?? 'Upcoming')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setFieldErrors({})

    // An empty box goes as null, so the server's message says what's missing
    const number = cohortNumber.trim() === '' ? null : Number(cohortNumber)
    const body = { cohortNumber: number, startDate, endDate, status }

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
    <SidePanel
      open
      title={isNew ? 'Create cohort' : `Edit ${cohortName(cohort)}`}
      onClose={onClose}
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
              You can create a cohort before any trainees are accepted. Its tracks come from the
              staff you assign next.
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
    </SidePanel>
  )
}
