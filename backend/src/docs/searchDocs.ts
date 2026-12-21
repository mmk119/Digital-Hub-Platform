// Swagger docs for the search module: the top bar search (SCRUM-96).

const group = (schema: string) => ({
  type: 'array',
  maxItems: 5,
  items: { $ref: `#/components/schemas/${schema}` },
})

export const searchSchemas = {
  TraineeResult: {
    type: 'object',
    properties: {
      traineeId: { type: 'integer', example: 24 },
      fullName: { type: 'string', example: 'Bilal Odeh' },
      cohortNumber: { type: 'integer', nullable: true, example: 4 },
      trackName: { type: 'string', nullable: true, example: 'Full stack' },
    },
  },
  CohortResult: {
    type: 'object',
    properties: {
      cohortId: { type: 'integer', example: 4 },
      cohortNumber: { type: 'integer', example: 4 },
      trackName: { type: 'string', example: 'Full stack' },
      status: { type: 'string', enum: ['Upcoming', 'InTraining', 'Closed'], example: 'InTraining' },
    },
  },
  CompanyResult: {
    type: 'object',
    properties: {
      companyId: { type: 'integer', example: 3 },
      companyName: { type: 'string', example: 'Phoenician Pay' },
      field: { type: 'string', nullable: true, example: 'Fintech' },
    },
  },
  HiringRequestResult: {
    type: 'object',
    properties: {
      requestId: { type: 'integer', example: 2 },
      roleTitle: { type: 'string', example: 'Junior backend developer' },
      companyName: { type: 'string', example: 'Phoenician Pay' },
      status: {
        type: 'string',
        enum: ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled'],
        example: 'Open',
      },
    },
  },
  SearchResults: {
    type: 'object',
    properties: {
      trainees: group('TraineeResult'),
      cohorts: group('CohortResult'),
      companies: group('CompanyResult'),
      hiringRequests: group('HiringRequestResult'),
    },
  },
}

export const searchPaths = {
  '/search': {
    get: {
      tags: ['Search'],
      summary: 'Search trainees, cohorts, companies and hiring requests',
      description:
        'At most 5 results in each group, exact matches first. Each role only finds what it can open: ' +
        'the director everything; the admin trainees, cohorts and companies; a trainer the trainees ' +
        'and cohorts of their own cohorts, plus hiring requests when they are a lead trainer; the ' +
        'employment officer companies and hiring requests. A group the role cannot open is empty. ' +
        'Cohorts are found by number ("4" or "cohort 4") or by the start of the track name.',
      parameters: [
        {
          name: 'q',
          in: 'query',
          required: true,
          schema: { type: 'string', minLength: 1, maxLength: 100, example: 'bil' },
          description:
            'The text typed in the search box: at least 2 characters, or one digit for a cohort number.',
        },
      ],
      responses: {
        200: {
          description: 'The results, in four groups',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { $ref: '#/components/schemas/SearchResults' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
}
