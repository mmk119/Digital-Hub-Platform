import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { mockSignIn } from '../mocks/auth'
import { resetMockCohorts } from '../mocks/cohorts'
import { server } from '../mocks/server'
import { resetMockStaff } from '../mocks/staff'

// Every test talks to the fake API; a call with no handler fails the test
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  mockSignIn(null)
  resetMockStaff()
  resetMockCohorts()
  window.localStorage.clear()
})
afterAll(() => server.close())
