import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api, ApiError } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { initials } from '../../auth/roles'
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingRows,
  StatusPill,
  Table,
  type Column,
} from '../../components'
import { useApi } from '../../hooks/useApi'
import { useNotice } from '../../hooks/useNotice'
import PlacementOutcomeForm from '../placements/PlacementOutcomeForm'
import type { CompanyHiringRequest, CompanyPlacement, CompanyProfile } from './types'

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function formatDate(value: string | null) {
  return value ? dateFormat.format(new Date(value)) : '—'
}

function hiringColumns(canManage: boolean): Column<CompanyHiringRequest>[] {
  return [
    {
      key: 'roleTitle',
      header: 'Role',
      render: (request) =>
        canManage ? (
          <Link
            to={`/hiring-requests/${request.hiringRequestId}`}
            className="font-semibold text-brand hover:underline"
          >
            {request.roleTitle}
          </Link>
        ) : (
          request.roleTitle
        ),
    },
    {
      key: 'developersNeeded',
      header: 'Developers needed',
    },
    {
      key: 'deadline',
      header: 'Deadline',
      render: (request) => formatDate(request.deadline),
    },
    {
      key: 'status',
      header: 'Status',
      render: (request) => <StatusPill status={request.status} />,
    },
  ]
}

const placementColumns: Column<CompanyPlacement>[] = [
  {
    key: 'traineeName',
    header: 'Trainee',
  },
  {
    key: 'roleTitle',
    header: 'Role',
  },
  {
    key: 'startDate',
    header: 'Start date',
    render: (placement) => formatDate(placement.startDate),
  },
  {
    key: 'endDate',
    header: 'End date',
    render: (placement) => formatDate(placement.endDate),
  },
  {
    key: 'outcome',
    header: 'Outcome',
    render: (placement) => <StatusPill status={placement.outcome} />,
  },
]

export default function CompanyProfilePage() {
  const { companyId } = useParams()
  const { user } = useAuth()

  const canManage = user?.role === 'Director' || user?.role === 'EmploymentOfficer'

  const result = useApi(
    async (signal) => {
      try {
        return await api.get<{ data: CompanyProfile }>(
          `/companies/${encodeURIComponent(companyId ?? '')}`,
          { signal },
        )
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 404) return null
        throw cause
      }
    },
    [companyId, user?.userId],
  )

  if (result.loading) return <LoadingRows label="Loading company profile" />

  if (result.error) {
    return <ErrorState message={result.error} onRetry={result.reload} />
  }

  const company = result.data?.data

  if (!company) {
    return (
      <EmptyState
        title="Company not found"
        message="This company may no longer be available."
        action={
          <Link to="/companies" className="text-brand underline">
            Back to companies
          </Link>
        }
      />
    )
  }

  return (
    <CompanyDetails
      key={company.companyId}
      company={company}
      canManage={canManage}
      onReload={result.reload}
    />
  )
}

interface CompanyDetailsProps {
  company: CompanyProfile
  canManage: boolean
  onReload: () => void
}

function CompanyDetails({ company, canManage, onReload }: CompanyDetailsProps) {
  const navigate = useNavigate()
  // "Changes saved." after the edit company page saves
  const [notice] = useNotice()
  const [selectedPlacement, setSelectedPlacement] = useState<CompanyPlacement | null>(null)

  const historyColumns: Column<CompanyPlacement>[] = canManage
    ? [
        ...placementColumns,
        {
          key: 'actions',
          header: 'Actions',
          hideLabelOnCard: true,
          render: (placement) => (
            <Button
              variant="quiet"
              aria-label={`Correct outcome for ${placement.traineeName}`}
              onClick={() => setSelectedPlacement(placement)}
            >
              Correct outcome
            </Button>
          ),
        },
      ]
    : placementColumns

  const finishedPlacements = company.placements.filter(
    (placement) => placement.outcome !== 'InInternship',
  )

  const retentionRate =
    finishedPlacements.length > 0
      ? `${Math.round((company.keptCount / finishedPlacements.length) * 100)}%`
      : 'No data yet'

  const companyInfo = [company.field, company.location].filter(Boolean).join(' · ')

  return (
    <div className="min-w-0 max-w-[1200px] space-y-6 text-ink [overflow-wrap:anywhere]">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link to="/companies" className="text-brand underline focus-visible:outline-2">
          Companies
        </Link>
        {' / '}
        <span aria-current="page">{company.companyName}</span>
      </nav>

      {notice && (
        <p
          role="status"
          className="rounded-control border border-ok bg-ok-tint px-4 py-3 text-sm text-ok"
        >
          {notice}
        </p>
      )}

      <header className="flex flex-wrap items-start justify-between gap-5 rounded-card border border-line bg-paper p-4 sm:p-6">
        <div className="flex min-w-0 items-start gap-4">
          <span
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-card bg-brand-tint text-2xl font-bold text-brand-dark sm:size-20"
          >
            {initials(company.companyName)}
          </span>

          <div className="min-w-0 space-y-2">
            <h2 className="text-2xl font-bold text-heading sm:text-[26px]">
              {company.companyName}
            </h2>

            <p className="text-sm text-muted">{companyInfo || 'Partner company'}</p>
          </div>
        </div>

        {canManage && (
          <Button
            variant="secondary"
            className="max-sm:w-full"
            onClick={() => navigate(`/companies/${company.companyId}/edit`)}
          >
            Edit company
          </Button>
        )}
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="min-w-0 rounded-card border border-line bg-paper p-5 sm:p-6">
          <h3 className="mb-4 text-lg font-bold text-heading">About company</h3>

          <p className="text-sm leading-relaxed whitespace-pre-wrap text-muted">
            {company.description || 'No company description added yet.'}
          </p>

          <dl className="mt-5 space-y-3 border-t border-line pt-4 text-sm">
            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Field</dt>
              <dd className="font-medium">{company.field || '—'}</dd>
            </div>

            <div className="flex flex-wrap justify-between gap-2">
              <dt className="text-muted">Location</dt>
              <dd className="font-medium">{company.location || '—'}</dd>
            </div>
          </dl>
        </section>

        <section className="min-w-0 rounded-card border border-line bg-paper p-5 sm:p-6">
          <h3 className="mb-4 text-lg font-bold text-heading">Contact information</h3>

          <dl className="space-y-4 text-sm">
            <div>
              <dt className="text-muted">Contact name</dt>
              <dd className="mt-1 font-semibold">{company.contactName}</dd>
            </div>

            <div>
              <dt className="text-muted">Contact role</dt>
              <dd className="mt-1">{company.contactRole || '—'}</dd>
            </div>

            <div>
              <dt className="text-muted">Phone</dt>
              <dd className="mt-1">
                {company.contactPhone ? (
                  <a
                    href={`tel:${company.contactPhone.replace(/\s/g, '')}`}
                    className="text-brand hover:underline"
                  >
                    {company.contactPhone}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>

            <div>
              <dt className="text-muted">Email</dt>
              <dd className="mt-1">
                {company.contactEmail ? (
                  <a href={`mailto:${company.contactEmail}`} className="text-brand hover:underline">
                    {company.contactEmail}
                  </a>
                ) : (
                  '—'
                )}
              </dd>
            </div>
          </dl>
        </section>
      </div>

      <section className="rounded-card border border-line bg-paper p-5 sm:p-6">
        <h3 className="mb-4 text-lg font-bold text-heading">Track record</h3>

        <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-control border border-line bg-paper-2 p-4">
            <dt className="text-sm font-medium text-muted">Total placements</dt>
            <dd className="mt-2 text-3xl font-bold text-heading">{company.placedCount}</dd>
          </div>

          <div className="rounded-control border border-line bg-paper-2 p-4">
            <dt className="text-sm font-medium text-muted">Kept trainees</dt>
            <dd className="mt-2 text-3xl font-bold text-ok">{company.keptCount}</dd>
          </div>

          <div className="rounded-control border border-line bg-paper-2 p-4">
            <dt className="text-sm font-medium text-muted">Retention rate</dt>
            <dd className="mt-2 text-3xl font-bold text-heading">{retentionRate}</dd>
          </div>
        </dl>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-heading">Hiring requests</h3>

          {canManage && (
            <Link
              to={`/hiring-requests/new?companyId=${company.companyId}`}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-brand px-5 text-[15px] font-semibold text-white transition-colors hover:bg-brand-dark max-sm:w-full"
            >
              <span aria-hidden="true" className="text-xl">
                +
              </span>
              New hiring request
            </Link>
          )}
        </div>

        <Table
          caption="Company hiring requests"
          columns={hiringColumns(canManage)}
          rows={company.hiringRequests}
          rowKey={(request) => request.hiringRequestId}
          empty={{
            title: 'No hiring requests yet',
            message: 'Hiring requests for this company will appear here.',
          }}
        />
      </section>

      <section className="space-y-4">
        <h3 className="text-lg font-bold text-heading">Past placements</h3>

        <Table
          caption="Company placements"
          columns={historyColumns}
          rows={company.placements}
          rowKey={(placement) => placement.placementId}
          empty={{
            title: 'No placements yet',
            message: 'Trainees placed with this company will appear here.',
          }}
        />
      </section>

      {selectedPlacement && canManage && (
        <PlacementOutcomeForm
          placement={{ ...selectedPlacement, companyName: company.companyName }}
          title="Correct outcome"
          onClose={() => setSelectedPlacement(null)}
          onSaved={() => {
            setSelectedPlacement(null)
            onReload()
          }}
        />
      )}
    </div>
  )
}
