// Holidays page (SCRUM-99): directors and admins keep the list; no attendance is taken on a holiday.
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError, api, errorMessage, fieldErrorsOf } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, ConfirmDialog, Field, Table, type Column } from '../../components'
import { useApi } from '../../hooks/useApi'
import {
  holidaySchema,
  longDate,
  splitHolidays,
  todayInBeirut,
  type CheckedHoliday,
  type Holiday,
  type HolidayValues,
} from './holidayRules'

export default function HolidaysPage() {
  const { user } = useAuth()
  const [notice, setNotice] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Holiday | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const holidays = useApi(
    (signal) => api.get<{ data: Holiday[] }>('/holidays', { signal }),
    [user?.userId],
  )
  const { upcoming, past } = splitHolidays(holidays.data?.data ?? [], todayInBeirut())
  const loaded = holidays.data?.data

  async function remove() {
    if (!removing) return
    setRemoveBusy(true)
    setRemoveError(null)
    try {
      await api.delete(`/holidays/${removing.date}`)
      setNotice(`${removing.name} removed. Attendance can be taken on ${longDate(removing.date)}.`)
      setRemoving(null)
      holidays.reload()
    } catch (cause) {
      // Someone else removed it already: the list is out of date, so close and refresh
      if (cause instanceof ApiError && cause.status === 404) {
        setRemoving(null)
        holidays.reload()
      } else setRemoveError(errorMessage(cause))
    } finally {
      setRemoveBusy(false)
    }
  }

  const columns: Column<Holiday>[] = [
    { key: 'date', header: 'Date', render: (h) => longDate(h.date) },
    { key: 'name', header: 'Holiday' },
    {
      key: 'remove',
      header: 'Action',
      align: 'right',
      hideLabelOnCard: true,
      render: (h) => (
        <Button
          variant="quiet"
          aria-label={`Remove ${h.name}, ${longDate(h.date)}`}
          onClick={() => {
            setNotice(null)
            setRemoveError(null)
            setRemoving(h)
          }}
        >
          Remove
        </Button>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-5">
      <p className="text-[17px] font-semibold text-heading" aria-live="polite">
        {loaded
          ? `${loaded.length} ${loaded.length === 1 ? 'holiday' : 'holidays'}, ${upcoming.length} upcoming`
          : ' '}
      </p>
      <p className="max-w-2xl text-muted">
        There's no class on a holiday: Take attendance shows a notice instead of the sheet, and the
        day never counts in an attendance rate.
      </p>

      <AddHoliday
        onAdded={(holiday) => {
          setNotice(`${holiday.name} added for ${longDate(holiday.date)}.`)
          holidays.reload()
        }}
        onStart={() => setNotice(null)}
      />

      {notice && (
        <p
          role="status"
          className="rounded-control border border-ok/30 bg-ok-tint px-4 py-3 font-semibold text-ok"
        >
          {notice}
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-heading">Upcoming</h2>
        <Table
          caption="Upcoming holidays"
          columns={columns}
          rows={loaded && upcoming}
          rowKey={(h) => h.date}
          loading={holidays.loading && !loaded}
          error={holidays.error}
          onRetry={holidays.reload}
          empty={{ title: 'No upcoming holidays', message: 'Add one with the form above.' }}
        />
      </section>

      {loaded && past.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-heading">Past</h2>
          <Table caption="Past holidays" columns={columns} rows={past} rowKey={(h) => h.date} />
        </section>
      )}

      <ConfirmDialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? 'this holiday'}?`}
        confirmLabel="Remove holiday"
        cancelLabel="Keep it"
        danger
        loading={removeBusy}
        error={removeError}
        onConfirm={() => void remove()}
        onCancel={() => setRemoving(null)}
      >
        {removing && (
          <p>{`${longDate(removing.date)} becomes a class day, so trainers can take attendance on it.`}</p>
        )}
      </ConfirmDialog>
    </div>
  )
}

// The "Add a holiday" form: react-hook-form with the same Zod rules as the API
function AddHoliday({
  onAdded,
  onStart,
}: {
  onAdded: (holiday: Holiday) => void
  onStart: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors, isValid, isSubmitting },
  } = useForm<HolidayValues, unknown, CheckedHoliday>({
    resolver: zodResolver(holidaySchema),
    mode: 'onChange',
    defaultValues: { date: '', name: '' },
  })

  async function save(values: CheckedHoliday) {
    setError(null)
    onStart()
    try {
      const { data } = await api.post<{ data: Holiday }>('/holidays', values)
      reset()
      onAdded(data)
    } catch (cause) {
      const fields = fieldErrorsOf(cause)
      // The 409 "This day is already a holiday." goes under the date
      if (cause instanceof ApiError && cause.status === 409) {
        setFieldError('date', { type: 'server', message: fields.date ?? cause.message })
      } else if (fields.date || fields.name) {
        if (fields.date) setFieldError('date', { type: 'server', message: fields.date })
        if (fields.name) setFieldError('name', { type: 'server', message: fields.name })
      } else setError(errorMessage(cause))
    }
  }

  return (
    <form
      noValidate
      aria-label="Add a holiday"
      onSubmit={(event) => void handleSubmit(save)(event)}
      className="flex flex-col gap-4 rounded-card border border-line bg-paper p-5"
    >
      <h2 className="text-lg font-bold text-heading">Add a holiday</h2>
      <div className="grid gap-4 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] sm:items-start">
        <Field label="Date" error={errors.date?.message}>
          {(props) => (
            <input
              id={props.id}
              type="date"
              className="input"
              aria-describedby={props.describedBy}
              aria-invalid={props.invalid}
              {...register('date')}
            />
          )}
        </Field>
        <Field label="Name" error={errors.name?.message} hint="ex: Christmas">
          {(props) => (
            <input
              id={props.id}
              className="input"
              maxLength={100}
              autoComplete="off"
              aria-describedby={props.describedBy}
              aria-invalid={props.invalid}
              {...register('name')}
            />
          )}
        </Field>
        <Button
          type="submit"
          className="sm:mt-[29px]"
          loading={isSubmitting}
          disabled={!isValid || isSubmitting}
        >
          Add holiday
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm font-semibold text-danger">
          {error}
        </p>
      )}
    </form>
  )
}
