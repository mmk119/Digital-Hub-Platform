// All fake API answers. One line per module; each owner keeps their own file.
// Any call without a handler here goes to the real API.

import { cohortHandlers } from './cohorts'

export const handlers = [...cohortHandlers]
