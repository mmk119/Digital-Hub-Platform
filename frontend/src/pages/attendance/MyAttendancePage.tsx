import { useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../auth/AuthContext'
import { Button } from '../../components/Button'
import { ErrorState } from '../../components/ErrorState'
import { LoadingRows } from '../../components/LoadingRows'
import { useApi } from '../../hooks/useApi'
import AttendanceCalendar from './AttendanceCalendar'
import AttendanceSummary from './AttendanceSummary'
import RequestAbsencePanel from './RequestAbsencePanel'
import AbsenceHistory from './AbsenceHistory'
import type { MyAttendance, MyAbsenceRequest } from './myAttendanceTypes'

// Get the current month using Beirut time.
function currentMonth() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Beirut',
  })
    .format(new Date())
    .slice(0, 7)
}

export default function MyAttendancePage() {
  const { user } = useAuth()

  return <TraineeAttendance key={user?.userId} />
}

function TraineeAttendance() {
  const [month, setMonth] = useState(currentMonth)
  const [panelOpen, setPanelOpen] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')

  // Load attendance for the selected month.
  const attendance = useApi(
    (signal) =>
      api.get<{ data: MyAttendance }>('/me/attendance', {
        query: { month },
        signal,
      }),
    [month],
  )

  // Load the signed-in trainee's absence requests.
  const absences = useApi(
    (signal) => api.get<{ data: MyAbsenceRequest[] }>('/me/absence-requests', { signal }),
    [],
  )

  function handleCreated(request: MyAbsenceRequest) {
    setSuccessMessage(`Absence request submitted successfully. Status: ${request.status}.`)

    absences.reload()
  }

  function openPanel() {
    setSuccessMessage('')
    setPanelOpen(true)
  }

  const attendanceData = attendance.data?.data

  return (
    <div className="min-w-0 space-y-6">
      {/* Request an absence */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Button variant="primary" onClick={openPanel}>
          Request an absence
        </Button>
      </div>

      {/* Success message */}
      {successMessage && (
        <div
          role="status"
          className="rounded-control border border-ok bg-ok-tint px-4 py-3 text-sm font-semibold text-ok"
        >
          {successMessage}
        </div>
      )}

      {/* Monthly attendance */}
      {attendance.loading ? (
        <LoadingRows columns={7} label="Loading attendance" />
      ) : attendance.error ? (
        <ErrorState message={attendance.error} onRetry={attendance.reload} />
      ) : attendanceData ? (
        <>
          <AttendanceSummary month={month} attendance={attendanceData} onMonthChange={setMonth} />

          <AttendanceCalendar month={month} days={attendanceData.days} />
        </>
      ) : null}

      {/* Previous absence requests */}
      <AbsenceHistory
        requests={absences.data?.data ?? []}
        loading={absences.loading}
        error={absences.error}
        onRetry={absences.reload}
      />

      {/* Absence request form */}
      {panelOpen && (
        <RequestAbsencePanel onClose={() => setPanelOpen(false)} onCreated={handleCreated} />
      )}
    </div>
  )
}
