// One day by default. Only dates and a reason go to the API.
import { useState, type FormEvent } from 'react'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { Button } from '../../components/Button'
import { SidePanel } from '../../components/SidePanel'
import { absenceDates } from './absenceDates'
export function RequestAbsencePanel({
  onClose,
  onSent,
}: {
  onClose: () => void
  onSent: () => void
}) {
  const { today, earliest } = absenceDates()
  const [start, setStart] = useState(today)
  const [end, setEnd] = useState(today)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    if (reason.trim().length < 10) {
      setError('Enter at least 10 characters for the reason.')
      return
    }
    setBusy(true)
    try {
      await api.post('/me/absence-requests', {
        startDate: start,
        endDate: end,
        reason: reason.trim(),
      })
      onSent()
    } catch (e) {
      setError(Object.values(fieldErrorsOf(e)).join(' ') || errorMessage(e))
      setBusy(false)
    }
  }
  return (
    <SidePanel
      open
      title="Request an absence"
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <Button type="submit" form="absence-form" loading={busy}>
          Send request
        </Button>
      }
    >
      <form id="absence-form" className="grid gap-5" onSubmit={submit}>
        <p className="text-muted">
          Choose one or more days. You can go back up to 7 days from today in Beirut.
        </p>
        <label className="grid gap-2 font-semibold">
          Start date
          <input
            type="date"
            className="input"
            required
            min={earliest}
            value={start}
            onChange={(e) => {
              const next = e.target.value
              setStart(next)
              if (end === start || end < next) setEnd(next)
            }}
          />
        </label>
        <label className="grid gap-2 font-semibold">
          End date
          <input
            type="date"
            className="input"
            required
            min={start || earliest}
            value={end}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <div>
          <label htmlFor="reason" className="font-semibold">
            Reason
          </label>
          <textarea
            id="reason"
            className="mt-2 min-h-32 w-full rounded-control border border-line-strong p-3"
            required
            maxLength={500}
            value={reason}
            aria-describedby="reason-limit"
            onChange={(e) => setReason(e.target.value)}
          />
          <p id="reason-limit" className="text-sm text-muted">
            At least 10 characters · {reason.length}/500
          </p>
        </div>
        <p className="rounded-control bg-paper-2 p-3 text-sm text-muted">
          You can’t edit or cancel a sent request. If you make a mistake, send a new one and ask
          staff to reject the old one.
        </p>
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
      </form>
    </SidePanel>
  )
}
