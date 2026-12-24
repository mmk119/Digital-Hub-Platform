// Hiring requests: /hiring-requests/new, the form to create a request, on its own page.
import { zodResolver } from '@hookform/resolvers/zod'
import { useId, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useNavigate, useSearchParams } from 'react-router'
import { api, errorMessage, fieldErrorsOf } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button, Field, FileDrop, FormPage, savedState } from '../../components'
import { useApi } from '../../hooks/useApi'
import type { CompanyListItem, HiringRequestDetail } from './types'

import {
  hiringRequestForm,
  MAX_DEVELOPERS,
  type HiringRequestValues,
  type CheckedHiringRequest,
} from './hiringRequestRules'

export default function NewHiringRequestPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const formId = useId()

  const [error, setError] = useState<string | null>(null)
  const {
    register,
    control,
    setValue,
    clearErrors,
    setError: setFieldError,
    handleSubmit,
    formState,
  } = useForm<HiringRequestValues, unknown, CheckedHiringRequest>({
    resolver: zodResolver(hiringRequestForm),
    mode: 'onChange',
    defaultValues: {
      companyId: searchParams.get('companyId') ?? '',
      roleTitle: '',
      developersNeeded: '1',
      deadline: '',
      jdSource: 'file',
      jd: null,
      jdText: '',
    },
  })
  const { isValid, isSubmitting: saving, errors } = formState
  const jdSource = useWatch({ control, name: 'jdSource' })
  const jd = useWatch({ control, name: 'jd' }) ?? null
  const jdText = useWatch({ control, name: 'jdText' }) ?? ''
  const companyId = useWatch({ control, name: 'companyId' })
  const fieldErrors = Object.fromEntries(
    Object.entries(errors).map(([key, value]) => [
      key,
      typeof value?.message === 'string' ? value.message : undefined,
    ]),
  )

  const companiesResult = useApi(
    (signal) => api.get<{ data: CompanyListItem[] }>('/companies', { signal }),
    [user?.userId],
  )

  const companies = companiesResult.data?.data ?? []

  const selectedCompanyExists = companies.some((company) => String(company.companyId) === companyId)

  function changeFile(file: File | null) {
    setError(null)
    clearErrors('jd')
    setValue('jd', file, { shouldDirty: true, shouldValidate: true })
  }

  function close() {
    if (!saving) navigate('/hiring-requests')
  }

  async function save(values: CheckedHiringRequest) {
    if (!selectedCompanyExists || companiesResult.loading || companiesResult.error) return
    setError(null)
    const body = new FormData()
    body.append('companyId', values.companyId)
    body.append('roleTitle', values.roleTitle)
    body.append('developersNeeded', values.developersNeeded)
    if (values.deadline) body.append('deadline', values.deadline)
    if (values.jdSource === 'file') {
      if (!values.jd) return
      body.append('jd', values.jd)
    } else {
      body.append('jdText', values.jdText)
    }

    try {
      const response = await api.post<{ data: HiringRequestDetail }>('/hiring-requests', body)
      navigate(`/hiring-requests/${response.data.hiringRequestId}`, {
        replace: true,
        state: savedState(),
      })
    } catch (cause) {
      const details = fieldErrorsOf(cause)
      if (Object.keys(details).length > 0) {
        for (const [field, message] of Object.entries(details)) {
          const name = field === 'jd' && values.jdSource === 'text' ? 'jdText' : field
          setFieldError(name as keyof HiringRequestValues, { type: 'server', message })
        }
        setError('Check the fields marked in red.')
      } else {
        setError(errorMessage(cause))
      }
    }
  }

  return (
    <>
      <FormPage
        title="Create hiring request"
        back={{ to: '/hiring-requests', label: 'Hiring requests' }}
        footer={
          <>
            <Button variant="secondary" onClick={close} disabled={saving}>
              Cancel
            </Button>

            <Button
              type="submit"
              form={formId}
              loading={saving}
              disabled={
                !isValid ||
                saving ||
                !selectedCompanyExists ||
                companiesResult.loading ||
                Boolean(companiesResult.error) ||
                companies.length === 0
              }
            >
              Create hiring request
            </Button>
          </>
        }
      >
        <form id={formId} onSubmit={handleSubmit(save)} noValidate>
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
                  {...register('companyId', { onChange: () => setError(null) })}
                  className="input"
                  value={selectedCompanyExists ? companyId : ''}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  disabled={
                    companiesResult.loading ||
                    Boolean(companiesResult.error) ||
                    companies.length === 0
                  }
                  required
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
                  {...register('roleTitle', { onChange: () => setError(null) })}
                  className="input"
                  placeholder="Junior backend developer"
                  maxLength={150}
                  aria-describedby={describedBy}
                  aria-invalid={invalid}
                  required
                />
              )}
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Trainees needed *" error={fieldErrors.developersNeeded}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    {...register('developersNeeded', { onChange: () => setError(null) })}
                    type="number"
                    className="input"
                    min={1}
                    max={MAX_DEVELOPERS}
                    step={1}
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                    required
                  />
                )}
              </Field>

              <Field label="Deadline" hint="Optional" error={fieldErrors.deadline}>
                {({ id, describedBy, invalid }) => (
                  <input
                    id={id}
                    {...register('deadline', { onChange: () => setError(null) })}
                    type="date"
                    className="input"
                    aria-describedby={describedBy}
                    aria-invalid={invalid}
                  />
                )}
              </Field>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Job description *</legend>
              <div className="flex flex-wrap gap-4">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    value="file"
                    {...register('jdSource', {
                      onChange: () => {
                        clearErrors(['jd', 'jdText'])
                        setError(null)
                      },
                    })}
                  />
                  Upload a PDF
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="radio"
                    value="text"
                    {...register('jdSource', {
                      onChange: () => {
                        clearErrors(['jd', 'jdText'])
                        setError(null)
                      },
                    })}
                  />
                  Paste the text
                </label>
              </div>
              {jdSource === 'file' ? (
                <FileDrop
                  label="Job description (PDF) *"
                  file={jd}
                  onFileChange={changeFile}
                  error={fieldErrors.jd}
                  hint="PDF only, up to 5 MB."
                  disabled={saving}
                />
              ) : (
                <Field
                  label="Job description text *"
                  error={fieldErrors.jdText}
                  hint="50 to 20,000 characters."
                >
                  {({ id, describedBy, invalid }) => (
                    <textarea
                      id={id}
                      {...register('jdText', { onChange: () => setError(null) })}
                      className="input min-h-36"
                      rows={6}
                      aria-describedby={describedBy}
                      aria-invalid={invalid}
                      required
                    />
                  )}
                </Field>
              )}
              {jdSource === 'text' && (
                <p className="text-right text-sm text-muted">
                  {jdText.trim().length.toLocaleString('en-US')} / 20,000 characters
                </p>
              )}
              <p className="text-sm text-muted">
                The job description text is used for AI matching.
              </p>
            </fieldset>

            {error && (
              <p role="alert" className="text-sm font-semibold text-danger">
                {error}
              </p>
            )}
          </fieldset>
        </form>
      </FormPage>
    </>
  )
}
