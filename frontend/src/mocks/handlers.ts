import { attendanceHandlers } from './attendance'
import { authHandlers } from './auth'
import { cohortHandlers } from './cohorts'
import { companyHandlers } from './companies'
import { hiringRequestHandlers } from './hiringRequests'
import { matchingHandlers } from './matching'
import { myAttendanceHandlers } from './myAttendance'
import { myProfileHandlers } from './myProfile'
import { overviewHandlers } from './overview'
import { placementHandlers } from './placements'
import { searchHandlers } from './search'
import { staffHandlers } from './staff'
import { traineeHandlers } from './trainees'

export const handlers = [
  ...authHandlers,
  ...attendanceHandlers,
  ...cohortHandlers,
  ...traineeHandlers,
  ...myAttendanceHandlers,
  ...myProfileHandlers,
  ...staffHandlers,
  ...companyHandlers,
  ...hiringRequestHandlers,
  ...matchingHandlers,
  ...placementHandlers,
  ...searchHandlers,
  ...overviewHandlers,
]
