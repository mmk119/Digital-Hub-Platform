// All fake API answers. One line per module; each owner keeps their own file.
// Any call without a handler here goes to the real API.

import { attendanceHandlers } from './attendance'
import { authHandlers } from './auth'
import { cohortHandlers } from './cohorts'
import { companyHandlers } from './companies'
import { myProfileHandlers } from './myProfile'
import { staffHandlers } from './staff'
import { traineeHandlers } from './trainees'

export const handlers = [
  ...authHandlers,
  ...attendanceHandlers,
  ...cohortHandlers,
  ...traineeHandlers,
  ...myProfileHandlers,
  ...staffHandlers,
  ...companyHandlers,
]
