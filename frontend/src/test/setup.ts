import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'
import { mockSignIn } from '../mocks/auth'
import { server } from '../mocks/server'

// Every test talks to the fake API; a call with no handler fails the test
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
  mockSignIn(null)
  window.localStorage.clear()
})
afterAll(() => server.close())
