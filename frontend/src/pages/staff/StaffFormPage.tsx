// Staff accounts: /staff/new creates an account, /staff/:staffId/edit changes one (SCRUM-107).

import { useNavigate, useParams } from 'react-router'
import { RecordGate, savedState } from '../../components'
import { useRecord } from '../../hooks/useRecord'
import { StaffForm } from './StaffForm'
import type { StaffMember } from './staffTypes'

const back = { to: '/staff', label: 'Staff accounts' }

export default function StaffFormPage() {
  const { staffId } = useParams()
  const navigate = useNavigate()
  const close = () => navigate(back.to)
  const saved = (notice: string) => navigate(back.to, { state: savedState(notice) })

  const member = useRecord<StaffMember>(
    staffId === undefined ? null : `/staff/${encodeURIComponent(staffId)}`,
  )

  if (staffId === undefined) return <StaffForm member={null} onClose={close} onSaved={saved} />

  return (
    <RecordGate result={member} back={back} missing="Staff account not found">
      {(record) => (
        <StaffForm key={record.userId} member={record} onClose={close} onSaved={saved} />
      )}
    </RecordGate>
  )
}
