// The side panel to put a trainer on a cohort: which track, and as lead, instructor or assistant.

import { useId, useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, Field, SidePanel } from '../../components'
import { useApi } from '../../hooks/useApi'
import type { StaffMember } from '../staff/staffTypes'
import {
  POSITION_LABELS,
  POSITIONS,
  cohortName,
  type CohortDetail,
  type StaffPosition,
  type Track,
} from './cohortTypes'

interface AssignStaffPanelProps {
  cohort: CohortDetail
  onClose: () => void
  // Called with the cohort as it is now, and the line to show on the page
  onSaved: (cohort: CohortDetail, notice: string) => void
}

export function AssignStaffPanel({ cohort, onClose, onSaved }: AssignStaffPanelProps) {
  const formId = useId()
  const [userId, setUserId] = useState('')
  // Starts on the cohort's own track, the one whose Lead is the cohort's lead trainer
  const [trackId, setTrackId] = useState(String(cohort.trackId))
  const [position, setPosition] = useState<StaffPosition>(
    cohort.staff.some((member) => member.trackId === cohort.trackId && member.position === 'Lead')
      ? 'Instructor'
      : 'Lead',
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Only active trainers can teach, so the list asks for exactly those
  const trainers = useApi(
    (signal) =>
      api.get<{ data: StaffMember[] }>('/staff', {
        signal,
        query: { role: 'Trainer', active: 'true' },
      }),
    [],
  )
  const tracks = useApi((signal) => api.get<{ data: Track[] }>('/tracks', { signal }), [])
  const loadError = trainers.error ?? tracks.error

  const currentLead = cohort.staff.find(
    (member) => member.trackId === Number(trackId) && member.position === 'Lead',
  )

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    if (!userId) {
      setFieldErrors({ userId: 'Choose a trainer.' })
      setError('Check the fields marked in red.')
      return
    }

    setSaving(true)
    setFieldErrors({})

    try {
      const response = await api.post<{ data: CohortDetail }>(`/cohorts/${cohort.cohortId}/staff`, {
        userId: Number(userId),
        trackId: Number(trackId),
        position,
      })
      const person = trainers.data?.data.find((member) => member.userId === Number(userId))
      const track = tracks.data?.data.find((item) => item.trackId === Number(trackId))
      onSaved(
        response.data,
        `${person?.fullName ?? 'The trainer'} is now ${POSITION_LABELS[position].toLowerCase()} ` +
          `for ${track?.trackName ?? 'this track'} in ${cohortName(cohort)}.`,
      )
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
      title={`Assign staff to ${cohortName(cohort)}`}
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
            disabled={Boolean(loadError) || trainers.loading || tracks.loading}
          >
            Assign staff
          </Button>
        </>
      }
    >
      <form id={formId} className="flex flex-col gap-5" noValidate onSubmit={save}>
        {loadError && (
          <p role="alert" className="rounded-control bg-danger-tint px-4 py-3 text-danger">
            {loadError}
          </p>
        )}

        <fieldset disabled={saving} className="flex flex-col gap-4">
          <Field
            label="Trainer"
            error={fieldErrors.userId}
            hint="Only active trainer accounts are listed."
          >
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={userId}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setUserId(event.target.value)}
              >
                <option value="">
                  {trainers.loading ? 'Loading trainers' : 'Choose a trainer'}
                </option>
                {trainers.data?.data.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field label="Track" error={fieldErrors.trackId}>
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={trackId}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setTrackId(event.target.value)}
              >
                {(
                  tracks.data?.data ?? [
                    { trackId: cohort.trackId, trackName: cohort.trackName, isCohortTrack: true },
                  ]
                ).map((track) => (
                  <option key={track.trackId} value={track.trackId}>
                    {track.trackName}
                  </option>
                ))}
              </select>
            )}
          </Field>

          <Field
            label="Role in this cohort"
            error={fieldErrors.position}
            hint={
              currentLead
                ? `This track's lead trainer is ${currentLead.fullName}. Pick instructor or assistant.`
                : Number(trackId) === cohort.trackId
                  ? `The lead on ${cohort.trackName} is this cohort's lead trainer.`
                  : 'Each track has one lead trainer.'
            }
          >
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={position}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setPosition(event.target.value as StaffPosition)}
              >
                {POSITIONS.map((option) => (
                  <option key={option} value={option}>
                    {POSITION_LABELS[option]}
                  </option>
                ))}
              </select>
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
    </SidePanel>
  )
}
