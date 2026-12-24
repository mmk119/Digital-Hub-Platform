// Trainee profile: the side panel where the director or the admin changes the active enrollment.
// Graduated and Dropped close the enrollment, so the panel says that before saving.

import { useId, useState, type FormEvent } from 'react'
import { api, errorMessage } from '../../api/client'
import { Button, Field, SidePanel, StatusPill, statusLabel } from '../../components'
import type { Enrollment } from './types'

type Status = Enrollment['status']

const STATUSES: Status[] = ['Enrolled', 'InTraining', 'Graduated', 'Dropped']

// What each status means, shown under the select
const MEANINGS: Record<Status, string> = {
  Enrolled: 'Accepted, and classes have not started for them yet.',
  InTraining: 'Coming to classes now.',
  Graduated: 'Finished the program. This closes their enrollment today.',
  Dropped:
    'Left the program. This closes their enrollment today. To bring them back, add them to a cohort again with the same email.',
}

interface EnrollmentStatusPanelProps {
  traineeId: number
  fullName: string
  enrollment: Enrollment
  onClose: () => void
  // Called after the change, with the line to show on the page
  onSaved: (notice: string) => void
}

export function EnrollmentStatusPanel({
  traineeId,
  fullName,
  enrollment,
  onClose,
  onSaved,
}: EnrollmentStatusPanelProps) {
  const formId = useId()
  const [status, setStatus] = useState<Status | ''>('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const closes = status === 'Graduated' || status === 'Dropped'

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!status) {
      setError('Choose the new status.')
      return
    }

    setSaving(true)
    setError(null)

    try {
      await api.patch(`/trainees/${traineeId}/enrollment`, { status })
      const label = statusLabel(status).toLowerCase()
      onSaved(`${fullName}'s status in Cohort ${enrollment.cohortNumber} is now ${label}.`)
    } catch (caught) {
      setError(errorMessage(caught))
      setSaving(false)
    }
  }

  return (
    <SidePanel
      open
      title="Change enrollment status"
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={saving}
            variant={status === 'Dropped' ? 'danger' : 'primary'}
          >
            {status ? `Mark as ${statusLabel(status).toLowerCase()}` : 'Change status'}
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-[15px]">
        <span className="font-semibold">{fullName}</span>
        <span className="text-muted">in Cohort {enrollment.cohortNumber} is now</span>
        <StatusPill status={enrollment.status} />
      </div>

      <form id={formId} onSubmit={save} noValidate className="flex flex-col gap-4">
        <Field label="New status" hint={status ? MEANINGS[status] : undefined}>
          {(props) => (
            <select
              id={props.id}
              className="input"
              value={status}
              disabled={saving}
              aria-describedby={props.describedBy}
              onChange={(event) => {
                setStatus(event.target.value as Status | '')
                setError(null)
              }}
            >
              <option value="">Choose a status</option>
              {STATUSES.filter((option) => option !== enrollment.status).map((option) => (
                <option key={option} value={option}>
                  {statusLabel(option)}
                </option>
              ))}
            </select>
          )}
        </Field>

        {closes && (
          <p className="rounded-control bg-paper-2 px-4 py-3 text-[15px]">
            This can't be changed back from here.
          </p>
        )}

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
