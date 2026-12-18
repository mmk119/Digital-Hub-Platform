// Staff accounts page: the side panel to create an account, or to edit and turn one off.

import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { api, ApiError, errorMessage } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { ROLE_LABELS } from '../../auth/roles'
import { Button, ConfirmDialog, SidePanel, StatusPill } from '../../components'
import { STAFF_ROLES, staffRoleLabel, type StaffMember, type StaffRole } from './staffTypes'

interface StaffFormPanelProps {
  // null to create a new account
  member: StaffMember | null
  onClose: () => void
  // Called after any change, with the line to show on the page, ex: "Changes saved."
  onSaved: (notice: string) => void
}

// The server's field errors, ex: { email: 'Invalid email address' }
function fieldErrorsOf(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) {
    return {}
  }
  return Object.fromEntries(error.details.map((detail) => [detail.field, detail.message]))
}

interface FieldProps {
  label: string
  error?: string
  hint?: string
  children: (props: { id: string; describedBy?: string; invalid?: true }) => ReactNode
}

// A label, the input, and its hint or error under it, linked for screen readers
function Field({ label, error, hint, children }: FieldProps) {
  const id = useId()
  const noteId = `${id}-note`
  const note = error ?? hint

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-semibold">
        {label}
      </label>
      {children({ id, describedBy: note ? noteId : undefined, invalid: error ? true : undefined })}
      {note && (
        <p id={noteId} className={`text-sm ${error ? 'font-semibold text-danger' : 'text-muted'}`}>
          {note}
        </p>
      )}
    </div>
  )
}

export function StaffFormPanel({ member, onClose, onSaved }: StaffFormPanelProps) {
  const { user } = useAuth()
  const formId = useId()
  const isNew = member === null
  const isSelf = member !== null && member.userId === user?.userId
  // The server refuses these too; the page only hides what can't work
  const directorLocked = user?.role === 'Admin' && member?.role === 'Director'
  const roles = STAFF_ROLES.filter((role) => user?.role === 'Director' || role !== 'Director')

  const [fullName, setFullName] = useState(member?.fullName ?? '')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>(member?.role ?? 'Trainer')
  const [temporaryPassword, setTemporaryPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [confirmOff, setConfirmOff] = useState(false)
  const [statusSaving, setStatusSaving] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setFieldErrors({})

    try {
      if (isNew) {
        await api.post('/staff', { fullName, email, role, temporaryPassword })
        onSaved(`${fullName.trim()} can now sign in with the temporary password.`)
      } else {
        await api.put(`/staff/${member.userId}`, { fullName, role })
        onSaved('Changes saved.')
      }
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

  async function changeStatus(isActive: boolean) {
    if (!member) {
      return
    }

    setStatusSaving(true)
    setStatusError(null)

    try {
      await api.patch(`/staff/${member.userId}/status`, { isActive })
      onSaved(
        isActive
          ? `${member.fullName} can sign in again.`
          : `${member.fullName}'s account is turned off.`,
      )
    } catch (caught) {
      setStatusError(errorMessage(caught))
      setStatusSaving(false)
    }
  }

  const title = isNew ? 'Create staff account' : 'Edit staff account'

  return (
    <SidePanel
      open
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {!directorLocked && (
            <Button type="submit" form={formId} loading={saving}>
              {isNew ? 'Create staff account' : 'Save changes'}
            </Button>
          )}
        </>
      }
    >
      {directorLocked && (
        <p className="rounded-control bg-paper-2 px-4 py-3 text-[15px]">
          Only the director can change a director's account.
        </p>
      )}

      <form id={formId} onSubmit={save} noValidate className="flex flex-col gap-4">
        <fieldset disabled={saving || directorLocked} className="flex flex-col gap-4">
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

          {isNew ? (
            <Field label="Email" error={fieldErrors.email}>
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
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className="text-[15px] font-semibold">Email</p>
              <p className="text-[15px] break-all">{member.email}</p>
            </div>
          )}

          <Field
            label="Role"
            error={fieldErrors.role}
            hint={
              isSelf
                ? "You can't change your own role."
                : 'Lead, instructor or assistant is set per cohort, on the cohort page.'
            }
          >
            {(props) => (
              <select
                id={props.id}
                className="input"
                value={role}
                disabled={isSelf}
                aria-describedby={props.describedBy}
                aria-invalid={props.invalid}
                onChange={(event) => setRole(event.target.value as StaffRole)}
              >
                {/* A director shown to an admin stays in the list, so the select isn't blank */}
                {(directorLocked ? STAFF_ROLES : roles).map((option) => (
                  <option key={option} value={option}>
                    {ROLE_LABELS[option]}
                  </option>
                ))}
              </select>
            )}
          </Field>

          {isNew && (
            <Field
              label="Temporary password"
              error={fieldErrors.temporaryPassword}
              hint="At least 8 characters. Give it to them yourself; nothing is emailed."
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

      {/* Turning an account off or on is separate from the form, so it can't happen by mistake */}
      {!isNew && !isSelf && !directorLocked && (
        <section
          aria-label="Account"
          className="mt-2 flex flex-col gap-3 border-t border-line pt-5"
        >
          <div className="flex items-center gap-3">
            <span className="font-semibold">Account</span>
            <StatusPill tone={member.isActive ? 'green' : 'grey'}>
              {member.isActive ? 'Active' : 'Inactive'}
            </StatusPill>
            <span className="text-sm text-muted">{staffRoleLabel(member)}</span>
          </div>

          {member.isActive ? (
            <>
              <p className="text-sm text-muted">
                Turning it off signs them out right away. Their attendance and matches stay.
              </p>
              <Button variant="danger" className="self-start" onClick={() => setConfirmOff(true)}>
                Turn off account
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="secondary"
                className="self-start"
                loading={statusSaving}
                onClick={() => changeStatus(true)}
              >
                Turn on account
              </Button>
              {statusError && (
                <p role="alert" className="text-sm font-semibold text-danger">
                  {statusError}
                </p>
              )}
            </>
          )}
        </section>
      )}

      <ConfirmDialog
        open={confirmOff}
        title={`Turn off ${member?.fullName ?? ''}'s account?`}
        confirmLabel="Turn off account"
        cancelLabel="Keep it on"
        danger
        loading={statusSaving}
        error={statusError}
        onConfirm={() => changeStatus(false)}
        onCancel={() => {
          setConfirmOff(false)
          setStatusError(null)
        }}
      >
        They're signed out right away and can't sign in until it's turned on again. Nothing is
        deleted.
      </ConfirmDialog>
    </SidePanel>
  )
}
