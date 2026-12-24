// The Swagger (OpenAPI) description of the whole API, shown at http://localhost:3000/api/docs
// Each module describes its routes in its own xDocs.ts file, and this file puts them together.

import { attendancePaths } from './attendanceDocs'
import { authPaths, authSchemas, authSecuritySchemes } from './authDocs'
import { securitySchemes, sharedParameters, sharedResponses, sharedSchemas } from './components'
import { cohortPaths, cohortSchemas, trackPaths, trackSchemas } from './cohortDocs'
import { companyPaths, companySchemas } from './companyDocs'
import { exportPaths } from './exportDocs'
import { overviewPaths, overviewSchemas } from './overviewDocs'
import { matchingPaths, matchingSchemas } from './matchingDocs'
import { profilePaths } from './profileDocs'
import { staffPaths, staffSchemas } from './staffDocs'
import { traineePaths } from './traineeDocs'
import { placementPaths, placementSchemas } from './placementDocs'
import { searchPaths, searchSchemas } from './searchDocs'
import { stipendPaths, stipendSchemas } from './stipendDocs'

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Digital-Hub Platform API',
    version: '1.0.0',
    description:
      'Express, TypeScript and PostgreSQL. Sign in with POST /auth/login (every seed account uses ' +
      'Password123!) and the cookies do the rest. In development you can also click Authorize and ' +
      'put a seed UserID in X-Dev-User-Id (1 is Joseph Atallah, the director).',
  },
  // Relative, so "Try it out" calls the same server that shows this page
  servers: [{ url: '/api' }],
  tags: [
    { name: 'Health', description: 'Is the API and the database up' },
    { name: 'Auth', description: 'Sign in, stay signed in, sign out' },
    {
      name: 'Tracks',
      description:
        'Cohort tracks (Full stack, Mobile development) and subjects (English, Life skills)',
    },
    { name: 'Cohorts', description: 'Cohorts and who teaches in them' },
    { name: 'Staff', description: 'Staff accounts, for the director and the admin' },
    { name: 'Companies', description: 'Company management and placement history' },
    {
      name: 'AI matching',
      description:
        'The lead trainer runs AI matching on a hiring request, edits the ranked list and reads each CV',
    },
    { name: 'Placements', description: 'Placement overview and outcome management' },
    { name: 'Search', description: 'The top bar search, scoped to what each role can open' },
    { name: 'Exports', description: 'The register and the placement overview as Excel files' },
    { name: 'Overview', description: 'The first page of the director and the admin' },
    { name: 'Stipend', description: 'Read-only monthly earnings from attendance' },
  ],
  // Either the sign in cookie or, in development, the dev header
  security: [{ cookieAuth: [] }, { devUser: [] }],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'Check the API and the database',
        security: [],
        responses: {
          200: {
            description: 'Everything is up',
            content: {
              'application/json': {
                example: {
                  status: 'ok',
                  database: 'connected',
                  time: '2026-12-16 09:00:00.123456+02',
                },
              },
            },
          },
        },
      },
    },
    ...authPaths,
    ...attendancePaths,
    ...trackPaths,
    ...cohortPaths,
    ...traineePaths,
    ...profilePaths,
    ...staffPaths,
    ...companyPaths,
    ...matchingPaths,
    ...placementPaths,
    ...searchPaths,
    ...exportPaths,
    ...overviewPaths,
    ...stipendPaths,
  },
  components: {
    securitySchemes: { ...authSecuritySchemes, ...securitySchemes },
    schemas: {
      ...sharedSchemas,
      ...authSchemas,
      ...trackSchemas,
      ...cohortSchemas,
      ...staffSchemas,
      ...companySchemas,
      ...matchingSchemas,
      ...placementSchemas,
      ...searchSchemas,
      ...overviewSchemas,
      ...stipendSchemas,
    },
    parameters: sharedParameters,
    responses: sharedResponses,
  },
}
