import { useId, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, Field, FileDrop, SidePanel } from '../../components'
import { useApi } from '../../hooks/useApi'
import HiringRequestsPage from './HiringRequestsPage'
import type { CompanyListItem, HiringRequestDetail } from './types'

interface FormValues {
  companyId: string
  roleTitle: string
  developersNeeded: string
  deadline: string
}

const MAX_DEVELOPERS = 2147483647

export default function NewHiringRequestPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const formId = useId()

  const [values, setValues] = useState<FormValues>({
    companyId: searchParams.get('companyId') ?? '',
    roleTitle: '',
    developersNeeded: '1',
    deadline: '',
  })

  const [jd, setJd] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const companiesResult = useApi(
    (signal) => api.get<{ data: CompanyListItem[] }>('/companies', { signal }),
    [user?.userId],
  )

  const companies = companiesResult.data?.data ?? []

  const selectedCompanyExists = companies.some(
    (company) => String(company.companyId) === values.companyId,
  )

  function clearFieldError(field: string) {
    setFieldErrors((previous) => {
      const next = { ...previous }
      delete next[field]
      return next
    })

    setError(null)
  }

  function edit(field: keyof FormValues, value: string) {
    setValues((previous) => ({
      ...previous,
      [field]: value,
    }))

    clearFieldError(field)
  }

  function changeFile(file: File | null) {
    setJd(file)
    clearFieldError('jd')
  }

  function close() {
    if (!saving) {
      navigate('/hiring-requests')
    }
  }

  function validate(): Record<string, string> {
    const errors: Record<string, string> = {}

    if (!values.companyId || !selectedCompanyExists) {
      errors.companyId = 'Choose a company.'
    }

    if (!values.roleTitle.trim()) {
      errors.roleTitle = 'Enter the role title.'
    } else if (values.roleTitle.trim().length > 150) {
      errors.roleTitle = 'Use no more than 150 characters.'
    }

    const developersNeeded = Number(values.developersNeeded)

    if (
      !/^\d+$/.test(values.developersNeeded) ||
      !Number.isInteger(developersNeeded) ||
      developersNeeded < 1 ||
      developersNeeded > MAX_DEVELOPERS
    ) {
      errors.developersNeeded = 'Enter a whole number between 1 and 2147483647.'
    }

    if (!jd) {
      errors.jd = 'Choose a job description PDF.'
    } else if (jd.type !== 'application/pdf' && !jd.name.toLowerCase().endsWith('.pdf')) {
      errors.jd = 'Upload a PDF file.'
    } else if (jd.size > 5 * 1024 * 1024) {
      errors.jd = 'The file is bigger than 5 MB.'
    }

    return errors
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (saving || companiesResult.loading || companiesResult.error) {
      return
    }

    setError(null)

    const errors = validate()
    setFieldErrors(errors)

    if (Object.keys(errors).length > 0 || !jd) {
      setError('Check the fields marked in red.')
      return
    }

    const body = new FormData()

    body.append('companyId', values.companyId)
    body.append('roleTitle', values.roleTitle.trim())
    body.append('developersNeeded', values.developersNeeded)

    if (values.deadline) {
      body.append('deadline', values.deadline)
    }

    body.append('jd', jd)

    setSaving(true)

    try {
      const response = await api.post<{ data: HiringRequestDetail }>('/hiring-requests', body)

      navigate(`/hiring-requests/${response.data.hiringRequestId}`, {
        replace: true,
      })
    } catch (cause) {
      const details = fieldErrorsOf(cause)

      if (Object.keys(details).length > 0) {
        setFieldErrors(details)
        setError('Check the fields marked in red.')
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <HiringRequestsPage />

      <SidePanel
        open
        title="Create hiring request"
        onClose={close}
        footer={
          <>
            <Button
              type="submit"
              form={formId}
              loading={saving}
              disabled={
                companiesResult.loading || Boolean(companiesResult.error) || companies.length === 0
              }
            >
              Create hiring request
            </Button>

            <Button variant="secondary" onClick={close} disabled={saving}>
              Cancel
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={save} noValidate>
          <fieldset disabled={saving} className="flex min-w-0 flex-col gap-5">
            <p className="text-sm text-muted">Fields marked with * are required.</p>

            {companiesResult.loading && (
              <p role="status" className="text-sm text-muted">
                Loading companies...
              </p>
            )}

            {companiesResult.error && (
              <div role="alert" className="space-y-3 rounded-control border border-danger p-3">
                <p className="text-sm text-danger">{companiesResult.error}</p>

                <Button variant="secondary" onClick={companiesResult.reload}>
                  Try again
                </Button>
              </div>
            )}

            {!companiesResult.loading && !companiesResult.error && companies.length === 0 && (
              <p className="rounded-control border border-line p-3 text-sm text-muted">
                Add a partner company before creating a hiring request.
              </p>
            )}

            <Field label="Company *" error={fieldErrors.companyId}>
              {({ id, describedBy, invalid }) => (
                <select
                  id={id}
                  name="companyId"
                  className="input"
                  value={selectedCompanyExists ? values.companyId : ''}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={
                    companiesResult.loading ||
                    Boolean(companiesResult.error) ||
                    companies.length === 0
                  }
                  required
                  onChange={(event) => edit('companyId', event.target.value)}
                >
                  <option value="">Choose a company</option>

                  {companies.map((company) => (
                    <option key={company.companyId} value={company.companyId}>
                      {company.companyName}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label="Role title *" error={fieldErrors.roleTitle}>
              {({ id, describedBy, invalid }) => (
                <input
                  id={id}
                  name="roleTitle"
                  className="input"
                  placeholder="Junior backend developer"
                  value={values.roleTitle}
                  maxLength={150}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  required
                  onChange={(event) => edit('roleTitle', event.target.value)}
                />
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Trainees needed *" error={fieldErrors.developersNeeded}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    name="developersNeeded"
                    type="number"
                    className="input"
                    value={values.developersNeeded}
                    min={1}
                    max={MAX_DEVELOPERS}
                    step={1}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    required
                    onChange={(event) => edit('developersNeeded', event.target.value)}
                  />
                )}
              </Field>

              <Field label="Deadline" hint="Optional" error={fieldErrors.deadline}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    name="deadline"
                    type="date"
                    className="input"
                    value={values.deadline}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    onChange={(event) => edit('deadline', event.target.value)}
                  />
                )}
              </Field>
            </div>

            <FileDrop
              label="Job description (PDF) *"
              file={jd}
              onFileChange={changeFile}
              error={fieldErrors.jd}
              hint="PDF only, up to 5 MB."
              disabled={saving}
            />

            <p className="text-sm text-muted">
              The job description text will be extracted automatically for AI matching.
            </p>

            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            )}
          </fieldset>
        </form>
      </SidePanel>
    </>
  )
}
