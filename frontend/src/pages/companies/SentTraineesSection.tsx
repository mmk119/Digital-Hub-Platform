import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button, ErrorState, Field, LoadingRows, StatusPill } from '../../components'
import { useApi } from '../../hooks/useApi'
import { formatDate } from '../placements/formatDate'
import type { MatchAnswerBody, SentMatch } from './types'

const acceptanceSchema = z.object({
  startDate: z.iso.date('Enter the start date.'),
})

type AcceptanceValues = z.infer<typeof acceptanceSchema>

interface SentTraineesSectionProps {
  requestId: number
  onUpdated: () => void
}

export function SentTraineesSection({ requestId, onUpdated }: SentTraineesSectionProps) {
  const [busyMatchId, setBusyMatchId] = useState<number | null>(null)
  const result = useApi(
    async (signal) => {
      const response = await api.get<{ data: SentMatch[] }>(
        '/hiring-requests/' + requestId + '/sent-matches',
        { signal },
      )
      return response.data
    },
    [requestId],
  )

  async function record(matchId: number, body: MatchAnswerBody) {
    setBusyMatchId(matchId)
    try {
      await api.patch<{ data: SentMatch }>('/matches/' + matchId + '/answer', body)
      result.reload()
      onUpdated()
    } finally {
      setBusyMatchId(null)
    }
  }

  return (
    <section
      aria-label="Sent trainees"
      className="space-y-4 rounded-card border border-line bg-paper p-5"
    >
      <h3 className="text-lg font-bold text-heading">Sent trainees</h3>
      <p className="text-sm text-muted">
        Record the company's answer once for each trainee. Acceptance creates a placement.
      </p>
      {result.loading ? (
        <LoadingRows label="Loading sent trainees" />
      ) : result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : !result.data?.length ? (
        <p className="text-sm text-muted">No trainees have been sent yet.</p>
      ) : (
        <div className="space-y-3">
          {result.data.map((match) => (
            <SentTraineeRow
              key={match.matchId}
              match={match}
              disabled={busyMatchId !== null}
              saving={busyMatchId === match.matchId}
              onAnswer={(body) => record(match.matchId, body)}
            />
          ))}
        </div>
      )}
    </section>
  )
}

interface SentTraineeRowProps {
  match: SentMatch
  disabled: boolean
  saving: boolean
  onAnswer: (body: MatchAnswerBody) => Promise<void>
}

function SentTraineeRow({ match, disabled, saving, onAnswer }: SentTraineeRowProps) {
  const [choosingDate, setChoosingDate] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState,
  } = useForm<AcceptanceValues>({
    defaultValues: { startDate: '' },
    resolver: zodResolver(acceptanceSchema),
    mode: 'onChange',
  })

  async function save(body: MatchAnswerBody) {
    if (disabled) return
    setError(null)
    try {
      await onAnswer(body)
    } catch (cause) {
      const fields = fieldErrorsOf(cause)
      if (fields.startDate) {
        setFieldError('startDate', { type: 'server', message: fields.startDate })
      } else {
        setError(errorMessage(cause))
      }
    }
  }

  return (
    <article
      aria-label={match.traineeName}
      className="space-y-3 rounded-control border border-line bg-paper-2 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-semibold text-heading [overflow-wrap:anywhere]">
            {match.traineeName}
          </h4>
          <p className="mt-1 text-sm text-muted">Sent {formatDate(match.sentAt)}</p>
          {match.startDate && (
            <p className="mt-1 text-sm">Start date: {formatDate(match.startDate)}</p>
          )}
        </div>
        <StatusPill status={match.status} />
      </div>
      {match.status === 'Sent' && (
        <>
          <div className="flex flex-wrap gap-2">
            {!choosingDate && (
              <Button
                variant="primary"
                disabled={disabled}
                onClick={() => {
                  setError(null)
                  setChoosingDate(true)
                }}
              >
                Accepted
              </Button>
            )}
            <Button
              variant="secondary"
              disabled={disabled}
              loading={saving && !choosingDate}
              onClick={() => void save({ answer: 'NotAccepted' })}
            >
              Not accepted
            </Button>
          </div>
          {choosingDate && (
            <form
              noValidate
              onSubmit={handleSubmit(({ startDate }) => save({ answer: 'Accepted', startDate }))}
              className="space-y-3"
            >
              <Field label="Start date *" error={formState.errors.startDate?.message}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    type="date"
                    className="input"
                    required
                    disabled={disabled}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    {...register('startDate')}
                  />
                )}
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={disabled || !formState.isValid}
                  loading={formState.isSubmitting}
                >
                  Confirm acceptance
                </Button>
                <Button
                  variant="quiet"
                  disabled={disabled}
                  onClick={() => {
                    reset()
                    setChoosingDate(false)
                    setError(null)
                  }}
                >
                  Cancel acceptance
                </Button>
              </div>
            </form>
          )}
          {error && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {error}
            </p>
          )}
        </>
      )}
    </article>
  )
}
