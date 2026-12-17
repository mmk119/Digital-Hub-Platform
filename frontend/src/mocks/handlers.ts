// All fake API answers. One line per module; each owner keeps their own file.
// Any call without a handler here goes to the real API.

import { cohortHandlers } from './cohorts'
import { myProfileHandlers } from './myProfile'
import { traineeHandlers } from './trainees'

export const handlers = [...cohortHandlers, ...traineeHandlers, ...myProfileHandlers]
