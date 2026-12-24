// Cohorts: /cohorts/new creates a cohort, /cohorts/:cohortId/edit changes one (SCRUM-107).

import { useNavigate, useParams } from 'react-router'
import { api } from '../../api/client'
import { LoadingRows, RecordGate, savedState } from '../../components'
import { useApi } from '../../hooks/useApi'
import { useRecord } from '../../hooks/useRecord'
import { CohortForm } from './CohortForm'
import { cohortName, type Cohort, type CohortDetail } from './cohortTypes'

export default function CohortFormPage() {
  const { cohortId } = useParams()
  return cohortId === undefined ? <NewCohort /> : <EditCohort cohortId={cohortId} />
}

function NewCohort() {
  const navigate = useNavigate()
  // The number the new cohort most likely gets, ex: 6 after Cohort 5
  const cohorts = useApi((signal) => api.get<{ data: Cohort[] }>('/cohorts', { signal }), [])
  const all = cohorts.data?.data

  // Wait for the list so the number box starts filled; without it the director types the number
  if (cohorts.loading && !all) {
    return (
      <div className="mx-auto w-full max-w-3xl rounded-card border border-line bg-paper">
        <LoadingRows rows={4} columns={2} label="Loading" />
      </div>
    )
  }

  return (
    <CohortForm
      cohort={null}
      suggestedNumber={
        all ? Math.max(0, ...all.map((cohort) => cohort.cohortNumber)) + 1 : undefined
      }
      onClose={() => navigate('/cohorts')}
      onSaved={(cohort) =>
        navigate(`/cohorts/${cohort.cohortId}`, {
          state: savedState(`${cohortName(cohort)} is created. Assign its staff next.`),
        })
      }
    />
  )
}

function EditCohort({ cohortId }: { cohortId: string }) {
  const navigate = useNavigate()
  const cohort = useRecord<CohortDetail>(`/cohorts/${encodeURIComponent(cohortId)}`)
  const page = `/cohorts/${encodeURIComponent(cohortId)}`

  return (
    <RecordGate
      result={cohort}
      back={{ to: '/cohorts', label: 'Cohorts' }}
      missing="Cohort not found"
    >
      {(record) => (
        <CohortForm
          key={record.cohortId}
          cohort={record}
          onClose={() => navigate(page)}
          onSaved={() => navigate(page, { state: savedState('Changes saved.') })}
        />
      )}
    </RecordGate>
  )
}
