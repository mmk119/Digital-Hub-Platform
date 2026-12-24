import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { api, ApiError, errorMessage } from '../../api/client'
import { Button } from '../../components/Button'
import { Field } from '../../components/Field'
import { SidePanel } from '../../components/SidePanel'
import { absenceSchema, earliestAbsenceDate, type AbsenceInput } from './absenceRules'
import type { MyAbsenceRequest } from './myAttendanceTypes'

interface Props {
  onClose: () => void
  onCreated: (request: MyAbsenceRequest) => void
}

export default function RequestAbsencePanel({ onClose, onCreated }: Props) {
  const {
    register,
    handleSubmit,
    control,
    reset,
    setError,
    formState: { errors, isValid, isSubmitting },
  } = useForm<AbsenceInput>({
    resolver: zodResolver(absenceSchema),
    mode: 'onChange',
    defaultValues: {
      startDate: '',
      endDate: '',
      reason: '',
    },
  })

  const reason = useWatch({
    control,
    name: 'reason',
    defaultValue: '',
  })

  const earliestDate = earliestAbsenceDate()

  async function submitRequest(input: AbsenceInput) {
    try {
      const response = await api.post<{ data: MyAbsenceRequest }>('/me/absence-requests', input)

      reset()
      onCreated(response.data)
      onClose()
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        let hasFieldError = false

        for (const detail of err.details) {
          if (
            detail.field === 'startDate' ||
            detail.field === 'endDate' ||
            detail.field === 'reason'
          ) {
            setError(detail.field, {
              type: 'server',
              message: detail.message,
            })

            hasFieldError = true
          }
        }

        if (hasFieldError) return
      }

      setError('root.server', {
        type: 'server',
        message: errorMessage(err),
      })
    }
  }

  return (
    <SidePanel
      open={true}
      title="Request an absence"
      onClose={() => {
        if (!isSubmitting) onClose()
      }}
    >
      <form onSubmit={handleSubmit(submitRequest)} noValidate className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="From" error={errors.startDate?.message}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="date"
                className="input w-full min-w-0"
                min={earliestDate}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={isSubmitting}
                {...register('startDate', {
                  deps: ['endDate'],
                })}
              />
            )}
          </Field>

          <Field label="To" error={errors.endDate?.message}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                type="date"
                className="input w-full min-w-0"
                aria-describedby={describedBy}
                aria-invalid={invalid}
                disabled={isSubmitting}
                {...register('endDate')}
              />
            )}
          </Field>
        </div>

        <Field label="Reason" error={errors.reason?.message}>
          {({ id, describedBy, invalid }) => (
            <textarea
              id={id}
              rows={5}
              className="input min-h-32 w-full resize-y"
              placeholder="Tell the center why you will be away"
              aria-describedby={describedBy}
              aria-invalid={invalid}
              disabled={isSubmitting}
              {...register('reason')}
            />
          )}
        </Field>

        <div className="flex justify-between gap-3 text-sm">
          <span className="text-muted">10 to 500 characters</span>

          <span className={reason.trim().length > 500 ? 'text-danger' : 'text-muted'}>
            {reason.trim().length}/500
          </span>
        </div>

        {errors.root?.server?.message && (
          <p role="alert" className="text-sm text-danger">
            {errors.root.server.message}
          </p>
        )}

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            disabled={!isValid || isSubmitting}
          >
            Send request
          </Button>

          <Button type="button" variant="secondary" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </SidePanel>
  )
}
