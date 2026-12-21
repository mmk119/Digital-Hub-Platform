// What GET /api/search answers (SCRUM-96), and how each result shows in the search box.

import { statusLabel } from '../components'

export interface SearchResults {
  trainees: {
    traineeId: number
    fullName: string
    cohortNumber: number | null
    trackName: string | null
  }[]
  cohorts: { cohortId: number; cohortNumber: number; trackName: string; status: string }[]
  companies: { companyId: number; companyName: string; field: string | null }[]
  hiringRequests: { requestId: number; roleTitle: string; companyName: string; status: string }[]
}

// One line in the list: what it says, the small line under it, and where it opens
export interface SearchOption {
  key: string
  label: string
  detail: string
  to: string
}

export interface SearchGroup {
  title: string
  options: SearchOption[]
}

// The API needs 2 characters, or one digit for a cohort number
export function canSearch(text: string): boolean {
  return text.length >= 2 || /^\d$/.test(text)
}

// The API groups, in the order they show, without the empty ones
export function resultGroups(results: SearchResults): SearchGroup[] {
  const groups: SearchGroup[] = [
    {
      title: 'Trainees',
      options: results.trainees.map((t) => ({
        key: `trainee-${t.traineeId}`,
        label: t.fullName,
        detail:
          t.cohortNumber === null
            ? 'No cohort yet'
            : `Cohort ${t.cohortNumber}${t.trackName ? `, ${t.trackName}` : ''}`,
        to: `/trainees/${t.traineeId}`,
      })),
    },
    {
      title: 'Cohorts',
      options: results.cohorts.map((c) => ({
        key: `cohort-${c.cohortId}`,
        label: `Cohort ${c.cohortNumber}`,
        detail: `${c.trackName}, ${statusLabel(c.status).toLowerCase()}`,
        to: `/cohorts/${c.cohortId}`,
      })),
    },
    {
      title: 'Companies',
      options: results.companies.map((c) => ({
        key: `company-${c.companyId}`,
        label: c.companyName,
        detail: c.field ?? 'Company',
        to: `/companies/${c.companyId}`,
      })),
    },
    {
      title: 'Hiring requests',
      options: results.hiringRequests.map((r) => ({
        key: `request-${r.requestId}`,
        label: r.roleTitle,
        detail: `${r.companyName}, ${statusLabel(r.status).toLowerCase()}`,
        to: `/hiring-requests/${r.requestId}`,
      })),
    },
  ]
  return groups.filter((group) => group.options.length > 0)
}
