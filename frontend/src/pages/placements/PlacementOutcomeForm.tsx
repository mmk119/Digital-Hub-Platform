import { useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, Field, SidePanel, statusLabel } from '../../components'
import { formatDate } from './formatDate'
import type {
  PlacementOutcome,
  PlacementOutcomeBody,
  PlacementRecord,
  WorkingTrainee,
} from './types'

const outcomes: PlacementOutcome[] = ['InInternship', 'Kept', 'NotKept', 'Left']

interface PlacementOutcomeFormProps {
  placement: Pick<
    WorkingTrainee,
    | 'placementId'
    | 'traineeName'
    | 'companyName'
    | 'roleTitle'
    | 'startDate'
    | 'endDate'
    | 'outcome'
  >
  title?: string
  onClose: () => void
  onSaved: () => void
}

export default function PlacementOutcomeForm({
  placement,
  title = 'Update outcome',
  onClose,
  onSaved,
}: PlacementOutcomeFormProps) {
  const [outcome, setOutcome] = useState<PlacementOutcome>(placement.outcome)

  const [endDate, setEndDate] = useState(placement.endDate ?? '')

  const [errors, setErrors] = useState<Record<string, string>>({})

  const [generalError, setGeneralError] = useState<string | null>(null)

  const [saving, setSaving] = useState(false)

  const requiresEndDate = outcome === 'Left' || outcome === 'NotKept'

  function clearError(field: string) {
    setErrors((previous) => ({
      ...previous,
      [field]: '',
    }))

    setGeneralError(null)
  }

  function close() {
    if (!saving) onClose()
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (saving) return

    const nextErrors: Record<string, string> = {}

    if (requiresEndDate && !endDate) {
      nextErrors.endDate = 'An end date is required for this outcome.'
    } else if (endDate && endDate < placement.startDate) {
      nextErrors.endDate = 'The end date must be on or after the start date.'
    }

    setErrors(nextErrors)
    setGeneralError(null)

    if (Object.keys(nextErrors).length > 0) {
      setGeneralError('Check the fields marked in red.')
      return
    }

    const body: PlacementOutcomeBody = {
      outcome,
      endDate: endDate || null,
    }

    setSaving(true)

    try {
      await api.put<{ data: PlacementRecord }>(`/placements/${placement.placementId}`, body)

      onSaved()
    } catch (caught) {
      const fieldErrors = fieldErrorsOf(caught)

      setErrors(fieldErrors)

      setGeneralError(
        Object.keys(fieldErrors).length > 0
          ? 'Check the fields marked in red.'
          : errorMessage(caught),
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <SidePanel
      open
      title={title}
      onClose={close}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={close}>
            Cancel
          </Button>

          <Button type="submit" form="placement-outcome-form" loading={saving}>
            Save outcome
          </Button>
        </>
      }
    >
      <div className="rounded-control border border-line bg-paper-2 p-4">
        <p className="font-bold text-heading">{placement.traineeName}</p>

        <p className="mt-1 text-sm text-muted">{placement.companyName}</p>

        <p className="mt-1 text-sm text-muted">{placement.roleTitle}</p>

        <p className="mt-2 text-sm">Start date: {formatDate(placement.startDate)}</p>
      </div>

      <form id="placement-outcome-form" noValidate onSubmit={handleSubmit} className="space-y-5">
        <Field label="Outcome" error={errors.outcome}>
          {({ id, describedBy, invalid }) => (
            <select
              id={id}
              className="input"
              value={outcome}
              disabled={saving}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              onChange={(event) => {
                setOutcome(event.target.value as PlacementOutcome)

                clearError('outcome')
                clearError('endDate')
              }}
            >
              {outcomes.map((value) => (
                <option key={value} value={value}>
                  {statusLabel(value)}
                </option>
              ))}
            </select>
          )}
        </Field>

        <Field
          label="End date"
          error={errors.endDate}
          hint={requiresEndDate ? 'Required for this outcome.' : 'Optional for this outcome.'}
        >
          {({ id, describedBy, invalid }) => (
            <input
              id={id}
              type="date"
              className="input"
              min={placement.startDate}
              value={endDate}
              disabled={saving}
              required={requiresEndDate}
              aria-describedby={describedBy}
              aria-invalid={invalid}
              onChange={(event) => {
                setEndDate(event.target.value)
                clearError('endDate')
              }}
            />
          )}
        </Field>

        {generalError && (
          <p
            role="alert"
            className="rounded-control bg-danger-tint p-3 text-sm font-semibold text-danger"
          >
            {generalError}
          </p>
        )}
      </form>
    </SidePanel>
  )
}
