// Owner: Mohammad. SCRUM-26, design screen 5: staff accounts for the director and the admin.
// The table with search and filters; creating, editing or turning off an account opens its own page.

import { useDeferredValue, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../../api/client'
import { ROLE_LABELS } from '../../auth/roles'
import { Button, StatusPill, Table, type Column } from '../../components'
import { useApi } from '../../hooks/useApi'
import { useNotice } from '../../hooks/useNotice'
import {
  STAFF_ROLES,
  cohortsLabel,
  staffRoleLabel,
  type StaffMember,
  type StaffRole,
} from './staffTypes'

const columns: Column<StaffMember>[] = [
  { key: 'fullName', header: 'Name', hideLabelOnCard: true },
  {
    key: 'email',
    header: 'Email',
    render: (member) => <span className="text-sm break-all">{member.email}</span>,
  },
  { key: 'role', header: 'Role', render: staffRoleLabel },
  { key: 'cohorts', header: 'Cohorts', render: cohortsLabel },
  {
    key: 'isActive',
    header: 'Account',
    render: (member) => (
      <StatusPill tone={member.isActive ? 'green' : 'grey'}>
        {member.isActive ? 'Active' : 'Inactive'}
      </StatusPill>
    ),
  },
]

export default function StaffPage() {
  const [search, setSearch] = useState('')
  const [role, setRole] = useState<StaffRole | ''>('')
  const [active, setActive] = useState<'' | 'true' | 'false'>('')
  const navigate = useNavigate()
  const [notice] = useNotice()

  // Typing stays smooth: the list catches up with the search box a moment later
  const searchText = useDeferredValue(search.trim())

  const staff = useApi(
    (signal) =>
      api.get<{ data: StaffMember[] }>('/staff', {
        signal,
        query: {
          search: searchText || undefined,
          role: role || undefined,
          active: active || undefined,
        },
      }),
    [searchText, role, active],
  )

  const rows = staff.data?.data
  const activeCount = rows?.filter((member) => member.isActive).length ?? 0
  const filtered = Boolean(searchText || role || active)

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* The top bar already says "Staff accounts", so the page starts with the count */}
        <p className="text-[17px] font-semibold text-heading" aria-live="polite">
          {rows
            ? `${rows.length} ${rows.length === 1 ? 'account' : 'accounts'}, ${activeCount} active`
            : ' '}
        </p>
        <Button onClick={() => navigate('/staff/new')}>Create staff account</Button>
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-control border border-ok/30 bg-ok-tint px-4 py-3 font-semibold text-ok"
        >
          {notice}
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-60 flex-1 flex-col gap-1.5">
          <label htmlFor="staff-search" className="text-sm font-semibold">
            Search
          </label>
          <input
            id="staff-search"
            type="search"
            className="input"
            placeholder="Search by name or email"
            maxLength={100}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="staff-role" className="text-sm font-semibold">
            Role
          </label>
          <select
            id="staff-role"
            className="input"
            value={role}
            onChange={(event) => setRole(event.target.value as StaffRole | '')}
          >
            <option value="">All roles</option>
            {STAFF_ROLES.map((option) => (
              <option key={option} value={option}>
                {ROLE_LABELS[option]}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="staff-active" className="text-sm font-semibold">
            Account
          </label>
          <select
            id="staff-active"
            className="input"
            value={active}
            onChange={(event) => setActive(event.target.value as '' | 'true' | 'false')}
          >
            <option value="">Active and inactive</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>
      </div>

      <Table
        caption="Staff accounts"
        columns={columns}
        rows={rows}
        rowKey={(member) => member.userId}
        loading={staff.loading && !rows}
        error={staff.error}
        onRetry={staff.reload}
        onRowClick={(member) => navigate(`/staff/${member.userId}/edit`)}
        empty={
          filtered
            ? { title: 'No staff match these filters', message: 'Try another name or role.' }
            : { title: 'No staff accounts yet' }
        }
      />
    </div>
  )
}
