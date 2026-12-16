import { setupServer } from 'msw/node'
import { handlers } from './handlers'

// Used by the tests (src/test/setup.ts)
export const server = setupServer(...handlers)
