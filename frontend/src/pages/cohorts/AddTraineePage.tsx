// Cohorts: /cohorts/:cohortId/trainees/new adds a trainee and makes their account (SCRUM-107).

import { useNavigate, useParams } from 'react-router'
import { EmptyState, RecordGate, savedState } from '../../components'
import { useRecord } from '../../hooks/useRecord'
import { AddTraineeForm } from './AddTraineeForm'
import { cohortName, type CohortDetail } from './cohortTypes'

export default function AddTraineePage() {
  const { cohortId = '' } = useParams()
  const navigate = useNavigate()
  const page = `/cohorts/${encodeURIComponent(cohortId)}`
  const cohort = useRecord<CohortDetail>(page)

  return (
    <RecordGate
      result={cohort}
      back={{ to: '/cohorts', label: 'Cohorts' }}
      missing="Cohort not found"
    >
      {(record) =>
        // The same rule as the cohort page's button; the server refuses it too
        record.status === 'Closed' ? (
          <div className="mx-auto w-full max-w-3xl rounded-card border border-line bg-paper">
            <EmptyState
              title={`${cohortName(record)} is closed`}
              message="Trainees can't be added to a closed cohort."
            />
          </div>
        ) : (
          <AddTraineeForm
            cohort={record}
            onClose={() => navigate(page)}
            onSaved={(notice) => navigate(page, { state: savedState(notice) })}
          />
        )
      }
    </RecordGate>
  )
}
