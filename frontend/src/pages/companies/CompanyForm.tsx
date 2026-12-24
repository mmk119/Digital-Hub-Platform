// Companies: the form to add a company or edit one, on its own page.
import { useId, useState, type FormEvent } from 'react'
import { api, ApiError, errorMessage } from '../../api/client'
import { Button, FormPage } from '../../components'
import type { Company, CompanyBody } from './types'

interface CompanyFormProps {
  company?: Company
  onClose: () => void
  onSaved: (company: Company) => void
}

type FormValues = Required<CompanyBody>

const field =
  'mt-2 block w-full rounded-control border border-line-strong bg-paper p-3 font-normal focus-visible:outline-2 focus-visible:outline-brand'

function initialValues(company?: Company): FormValues {
  return {
    companyName: company?.companyName ?? '',
    description: company?.description ?? '',
    field: company?.field ?? '',
    location: company?.location ?? '',
    contactName: company?.contactName ?? '',
    contactRole: company?.contactRole ?? '',
    contactPhone: company?.contactPhone ?? '',
    contactEmail: company?.contactEmail ?? '',
  }
}

// Empty optional fields are left out of the request.
function toBody(values: FormValues): CompanyBody {
  return {
    companyName: values.companyName.trim(),
    description: values.description.trim() || undefined,
    field: values.field.trim() || undefined,
    location: values.location.trim() || undefined,
    contactName: values.contactName.trim(),
    contactRole: values.contactRole.trim() || undefined,
    contactPhone: values.contactPhone.trim() || undefined,
    contactEmail: values.contactEmail.trim(),
  }
}

export function CompanyForm({ company, onClose, onSaved }: CompanyFormProps) {
  const formId = useId()
  const [values, setValues] = useState(() => initialValues(company))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  const editing = company !== undefined
  const title = editing ? 'Edit company' : 'Add company'

  function edit(key: keyof FormValues, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    setFieldErrors((current) => ({ ...current, [key]: '' }))
    setError('')
  }

  function close() {
    if (!saving) onClose()
  }

  function fieldError(key: keyof FormValues) {
    return fieldErrors[key] ? (
      <p id={`${formId}-${key}-error`} className="mt-1 font-normal text-danger">
        {fieldErrors[key]}
      </p>
    ) : null
  }

  function inputProps(key: keyof FormValues) {
    return {
      name: key,
      className: field,
      value: values[key],
      'aria-invalid': Boolean(fieldErrors[key]),
      'aria-describedby': fieldErrors[key] ? `${formId}-${key}-error` : undefined,
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return

    setError('')
    setFieldErrors({})

    const body = toBody(values)
    const errors: Record<string, string> = {}

    if (!body.companyName) errors.companyName = 'Enter the company name.'
    if (!body.contactName) errors.contactName = 'Enter the contact name.'
    if (!body.contactEmail) errors.contactEmail = 'Enter the contact email.'

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    setSaving(true)

    try {
      const response = company
        ? await api.put<{ data: Company }>(`/companies/${company.companyId}`, body)
        : await api.post<{ data: Company }>('/companies', body)

      onSaved(response.data)
    } catch (cause) {
      if (cause instanceof ApiError && cause.details.length > 0) {
        setFieldErrors(
          Object.fromEntries(cause.details.map(({ field, message }) => [field, message])),
        )
        setError('Check the fields marked in red.')
      } else {
        setError(errorMessage(cause))
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <FormPage
      title={title}
      back={
        company
          ? { to: `/companies/${company.companyId}`, label: company.companyName }
          : { to: '/companies', label: 'Companies' }
      }
      heading={company?.companyName}
      footer={
        <>
          <Button variant="secondary" disabled={saving} onClick={close}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving}>
            {editing ? 'Save changes' : 'Add company'}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={save} noValidate>
        <fieldset disabled={saving} className="min-w-0 space-y-5 text-sm font-semibold">
          <p className="font-normal text-muted">Fields marked with * are required.</p>

          <label className="block">
            Company name *
            <input
              {...inputProps('companyName')}
              required
              maxLength={150}
              onChange={(event) => edit('companyName', event.target.value)}
            />
            {fieldError('companyName')}
          </label>

          <label className="block">
            Description
            <textarea
              {...inputProps('description')}
              rows={4}
              onChange={(event) => edit('description', event.target.value)}
            />
            {fieldError('description')}
          </label>

          <label className="block">
            Field
            <input
              {...inputProps('field')}
              maxLength={100}
              onChange={(event) => edit('field', event.target.value)}
            />
            {fieldError('field')}
          </label>

          <label className="block">
            Location
            <input
              {...inputProps('location')}
              maxLength={100}
              onChange={(event) => edit('location', event.target.value)}
            />
            {fieldError('location')}
          </label>

          <div className="border-t border-line pt-4">
            <h3 className="text-base font-bold text-heading">Contact information</h3>
          </div>

          <label className="block">
            Contact name *
            <input
              {...inputProps('contactName')}
              required
              maxLength={100}
              onChange={(event) => edit('contactName', event.target.value)}
            />
            {fieldError('contactName')}
          </label>

          <label className="block">
            Contact role
            <input
              {...inputProps('contactRole')}
              maxLength={100}
              onChange={(event) => edit('contactRole', event.target.value)}
            />
            {fieldError('contactRole')}
          </label>

          <label className="block">
            Contact phone
            <input
              {...inputProps('contactPhone')}
              type="tel"
              autoComplete="tel"
              minLength={6}
              maxLength={30}
              pattern="[+]?[0-9 ]+"
              title="Use digits, spaces and an optional leading +"
              onChange={(event) => edit('contactPhone', event.target.value)}
            />
            {fieldError('contactPhone')}
          </label>

          <label className="block">
            Contact email *
            <input
              {...inputProps('contactEmail')}
              type="email"
              autoComplete="email"
              required
              maxLength={150}
              onChange={(event) => edit('contactEmail', event.target.value)}
            />
            {fieldError('contactEmail')}
          </label>

          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
        </fieldset>
      </form>
    </FormPage>
  )
}
