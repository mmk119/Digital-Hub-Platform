import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { initials } from '../../auth/roles'
import { Button, Table, type Column } from '../../components'
import { SearchIcon } from '../../components/icons'
import { useApi } from '../../hooks/useApi'
import { CompanyForm } from './CompanyForm'
import type { CompanyListItem } from './types'

const columns: Column<CompanyListItem>[] = [
  {
    key: 'companyName',
    header: 'Company',
    render: (company) => (
      <Link
        to={`/companies/${company.companyId}`}
        className="flex items-center gap-3 text-brand hover:underline"
      >
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-tint text-sm font-bold text-brand-dark"
        >
          {initials(company.companyName)}
        </span>
        <span className="min-w-0 [overflow-wrap:anywhere]">{company.companyName}</span>
      </Link>
    ),
  },
  {
    key: 'field',
    header: 'Field',
    render: (company) => company.field || '—',
  },
  {
    key: 'location',
    header: 'Location',
    render: (company) => company.location || '—',
  },
  {
    key: 'contactName',
    header: 'Contact',
    render: (company) => (
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <p className="font-medium">{company.contactName}</p>
        {company.contactRole && <p className="mt-1 text-sm text-muted">{company.contactRole}</p>}
      </div>
    ),
  },
  {
    key: 'trackRecord',
    header: 'Track record',
    render: (company) => (
      <p className="text-sm">
        <span className="font-semibold">{company.placedCount}</span> placed,{' '}
        <span className="font-semibold text-ok">{company.keptCount}</span> kept
      </p>
    ),
  },
]

export default function CompaniesPage() {
  const { user } = useAuth()
  const [search, setSearch] = useState('')
  const [field, setField] = useState('')
  const [location, setLocation] = useState('')
  const [adding, setAdding] = useState(false)
  const [saved, setSaved] = useState(false)

  const canManage = user?.role === 'Director' || user?.role === 'EmploymentOfficer'

  const result = useApi(
    (signal) => api.get<{ data: CompanyListItem[] }>('/companies', { signal }),
    [user?.userId],
  )

  const companies = result.data?.data ?? []

  const fields = [...new Set(companies.map((company) => company.field).filter(Boolean))].sort()

  const locations = [
    ...new Set(companies.map((company) => company.location).filter(Boolean)),
  ].sort()

  const searchTerm = search.trim().toLowerCase()

  const filteredCompanies = companies.filter((company) => {
    const matchesSearch =
      company.companyName.toLowerCase().includes(searchTerm) ||
      company.contactName.toLowerCase().includes(searchTerm)

    const matchesField = !field || company.field === field
    const matchesLocation = !location || company.location === location

    return matchesSearch && matchesField && matchesLocation
  })

  const placedCount = companies.reduce((total, company) => total + company.placedCount, 0)

  const hasFilters = Boolean(searchTerm || field || location)

  function clearFilters() {
    setSearch('')
    setField('')
    setLocation('')
  }

  function openAddForm() {
    setSaved(false)
    setAdding(true)
  }

  function companySaved() {
    setAdding(false)
    setSaved(true)
    clearFilters()
    result.reload()
  }

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-heading">Partner companies</h2>

          {!result.loading && !result.error && (
            <p className="mt-1 text-sm text-muted">
              {companies.length} {companies.length === 1 ? 'company' : 'companies'} · {placedCount}{' '}
              {placedCount === 1 ? 'placement' : 'placements'}
            </p>
          )}
        </div>

        {canManage && (
          <Button
            className="max-sm:w-full"
            onClick={openAddForm}
            icon={
              <span aria-hidden="true" className="text-xl">
                +
              </span>
            }
          >
            Add company
          </Button>
        )}
      </header>

      {saved && (
        <p
          role="status"
          className="rounded-control border border-ok bg-ok-tint px-4 py-3 text-sm text-ok"
        >
          Company added successfully.
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-card border border-line bg-paper p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted">
            <SearchIcon />
          </span>
          <input
            type="search"
            aria-label="Search companies"
            placeholder="Search by company or contact..."
            className="input pl-10"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        <select
          aria-label="Filter by field"
          className="input lg:w-44"
          value={field}
          onChange={(event) => setField(event.target.value)}
        >
          <option value="">All fields</option>
          {fields.map((value) => (
            <option key={value} value={value ?? ''}>
              {value}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by location"
          className="input lg:w-44"
          value={location}
          onChange={(event) => setLocation(event.target.value)}
        >
          <option value="">All locations</option>
          {locations.map((value) => (
            <option key={value} value={value ?? ''}>
              {value}
            </option>
          ))}
        </select>

        {hasFilters && (
          <Button variant="quiet" onClick={clearFilters}>
            Clear filters
          </Button>
        )}
      </div>

      <Table
        caption="Partner companies"
        columns={columns}
        rows={filteredCompanies}
        rowKey={(company) => company.companyId}
        loading={result.loading}
        error={result.error}
        onRetry={result.reload}
        empty={
          hasFilters
            ? {
                title: 'No companies found',
                message: 'Try a different search or clear the filters.',
                action: (
                  <Button variant="secondary" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ),
              }
            : {
                title: 'No companies yet',
                message: 'Partner companies will appear here.',
                action: canManage ? <Button onClick={openAddForm}>Add company</Button> : undefined,
              }
        }
      />

      {adding && canManage && (
        <CompanyForm onClose={() => setAdding(false)} onSaved={companySaved} />
      )}
    </section>
  )
}
