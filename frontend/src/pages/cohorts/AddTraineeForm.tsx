// Cohort page: the form, on its own page, where the director or the admin adds a trainee to this cohort.
// One request makes the account and the enrollment; a returning trainee keeps their old account.

import { useId, useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, Field, FormPage } from '../../components'
import { cohortName, defaultJoinDate, formatDate, type CohortDetail } from './cohortTypes'

interface AddTraineeFormProps {
  cohort: CohortDetail
  onClose: () => void
  // Called after the trainee is added, with the line to show on the page
  onSaved: (notice: string) => void
}

interface AddedTrainee {
  userId: number
  fullName: string
  rejoined: boolean
}

export function AddTraineeForm({ cohort, onClose, onSaved }: AddTraineeFormProps) {
  const formId = useId()
  const name = cohortName(cohort)

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [joinedAt, setJoinedAt] = useState(() => defaultJoinDate(cohort))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setFieldErrors({})

    try {
      const { data } = await api.post<{ data: AddedTrainee }>('/trainees', {
        fullName,
        email,
        temporaryPassword,
        cohortId: cohort.cohortId,
        joinedAt,
      })
      onSaved(
        data.rejoined
          ? `${data.fullName} is back in ${name}. They sign in with their old password.`
          : `${data.fullName} is in ${name} and can sign in with the temporary password.`,
      )
    } catch (caught) {
      const fields = fieldErrorsOf(caught)
      // The field messages say what's wrong, so the box only points to them
      setError(
        Object.keys(fields).length ? 'Check the fields marked in red.' : errorMessage(caught),
      )
      setFieldErrors(fields)
      setSaving(false)
    }
  }

  return (
    <FormPage
      title={`Add trainee to ${name}`}
      back={{ to: `/cohorts/${cohort.cohortId}`, label: name }}
      heading={name}
      description={
        <>
          They join {name} as enrolled. Give them the email and temporary password yourself; nothing
          is emailed.
        </>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            Add trainee
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={save} noValidate className="flex flex-col gap-4">
        <fieldset disabled={saving} className="flex flex-col gap-4">
          <Field label="Full name" error={fieldErrors.fullName}>
            {(props) => (
              <input
                id={props.id}
                className="input"
                value={fullName}
                maxLength={100}
                autoComplete="off"
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setFullName(event.target.value)}
              />
            )}
          </Field>

          <Field
            label="Email"
            error={fieldErrors.email}
            hint="Coming back after dropping out? Use the same email to keep their old account."
          >
            {(props) => (
              <input
                id={props.id}
                type="email"
                className="input"
                value={email}
                maxLength={150}
                autoComplete="off"
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setEmail(event.target.value)}
              />
            )}
          </Field>

          <Field
            label="Temporary password"
            error={fieldErrors.temporaryPassword}
            hint="At least 8 characters. A returning trainee keeps their old password instead."
          >
            {(props) => (
              <input
                id={props.id}
                type="text"
                className="input"
                value={temporaryPassword}
                autoComplete="new-password"
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setTemporaryPassword(event.target.value)}
              />
            )}
          </Field>

          <Field
            label="Joining date"
            error={fieldErrors.joinedAt}
            hint={`Between ${formatDate(cohort.startDate)} and ${formatDate(cohort.endDate)}.`}
          >
            {(props) => (
              <input
                id={props.id}
                type="date"
                className="input"
                value={joinedAt}
                min={cohort.startDate}
                max={cohort.endDate}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setJoinedAt(event.target.value)}
              />
            )}
          </Field>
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
