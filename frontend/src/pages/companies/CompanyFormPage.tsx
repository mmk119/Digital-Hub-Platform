// Companies: /companies/new adds a company, /companies/:companyId/edit changes one (SCRUM-107).

import { useNavigate, useParams } from 'react-router'
import { RecordGate, savedState } from '../../components'
import { useRecord } from '../../hooks/useRecord'
import { CompanyForm } from './CompanyForm'
import type { Company } from './types'

export default function CompanyFormPage() {
  const { companyId } = useParams()
  const navigate = useNavigate()
  const company = useRecord<Company>(
    companyId === undefined ? null : `/companies/${encodeURIComponent(companyId)}`,
  )

  if (companyId === undefined) {
    return (
      <CompanyForm
        onClose={() => navigate('/companies')}
        onSaved={() => navigate('/companies', { state: savedState('Company added successfully.') })}
      />
    )
  }

  const page = `/companies/${encodeURIComponent(companyId)}`
  return (
    <RecordGate
      result={company}
      back={{ to: '/companies', label: 'Companies' }}
      missing="Company not found"
    >
      {(record) => (
        <CompanyForm
          key={record.companyId}
          company={record}
          onClose={() => navigate(page)}
          onSaved={() => navigate(page, { state: savedState('Changes saved.') })}
        />
      )}
    </RecordGate>
  )
}
