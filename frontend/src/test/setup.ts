import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { mockSignIn } from '../mocks/auth'
import { resetMockCohorts } from '../mocks/cohorts'
import { resetMockHolidays } from '../mocks/holidays'
import { resetMockMatching } from '../mocks/matching'
import { resetMockMyAttendance } from '../mocks/myAttendance'
import { server } from '../mocks/server'
import { resetMockSettings } from '../mocks/settings'
import { resetMockStaff } from '../mocks/staff'
import { resetMockMyProfile } from '../mocks/myProfile'
import { resetMockTrainees } from '../mocks/trainees'

// Every test talks to the fake API; a call with no handler fails the test
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  resetMockMyAttendance()
  mockSignIn(null)
  resetMockStaff()
  resetMockCohorts()
  resetMockMatching()
  resetMockTrainees()
  resetMockMyProfile()
  resetMockSettings()
  resetMockHolidays()
  window.localStorage.clear()
})
afterAll(() => server.close())
