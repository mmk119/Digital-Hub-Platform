// Swagger docs for the overview module (SCRUM-95): the first page of the director and the admin.

const counted = (item: object) => ({
  type: 'object',
  properties: {
    total: { type: 'integer', description: 'Every row, even past the 5 shown' },
    items: { type: 'array', maxItems: 5, items: item },
  },
})

const day = {
  type: 'object',
  properties: {
    date: { type: 'string', format: 'date' },
    presentOrLate: {
      type: 'integer',
      nullable: true,
      description: 'null until attendance is taken',
    },
    total: { type: 'integer', nullable: true },
  },
}

export const overviewSchemas = {
  Overview: {
    type: 'object',
    properties: {
      traineesInTraining: {
        type: 'object',
        properties: {
          total: { type: 'integer', example: 18 },
          cohorts: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                cohortId: { type: 'integer' },
                cohortNumber: { type: 'integer', example: 4 },
                trackName: { type: 'string', example: 'Full stack' },
              },
            },
          },
        },
      },
      today: {
        type: 'object',
        nullable: true,
        description: 'null while no cohort in training has taken attendance today',
        properties: {
          date: { type: 'string', format: 'date' },
          presentOrLate: { type: 'integer', example: 16 },
          absent: { type: 'integer', example: 1 },
          excused: { type: 'integer', example: 1 },
          total: { type: 'integer', example: 18 },
          notTakenCohorts: {
            type: 'array',
            items: { type: 'integer' },
            description: 'Cohort numbers that have not taken attendance yet today',
          },
        },
      },
      openHiringRequests: {
        type: 'object',
        nullable: true,
        description: 'Director only (null for the admin). Open, Matching and Sent requests',
        properties: {
          total: { type: 'integer', example: 3 },
          waitingForMatching: { type: 'integer', example: 2, description: 'Open or Matching' },
        },
      },
      placedThisYear: {
        type: 'object',
        nullable: true,
        description: 'Director only. Placements that started this year, by outcome',
        properties: {
          total: { type: 'integer', example: 5 },
          kept: { type: 'integer', example: 2 },
          inInternship: { type: 'integer', example: 1 },
          notKept: { type: 'integer', example: 1 },
          left: { type: 'integer', example: 1 },
        },
      },
      cohorts: {
        type: 'array',
        description: 'In training, upcoming, then the last one that closed',
        items: {
          type: 'object',
          properties: {
            cohortId: { type: 'integer' },
            cohortNumber: { type: 'integer' },
            trackName: { type: 'string' },
            status: { type: 'string', enum: ['InTraining', 'Upcoming', 'Closed'] },
            startDate: { type: 'string', format: 'date' },
            endDate: { type: 'string', format: 'date' },
            traineeCount: { type: 'integer' },
          },
        },
      },
      week: {
        type: 'array',
        description: 'Monday to Friday of this week, for each cohort in training',
        items: {
          type: 'object',
          properties: {
            cohortId: { type: 'integer' },
            cohortNumber: { type: 'integer' },
            traineeCount: { type: 'integer' },
            days: { type: 'array', minItems: 5, maxItems: 5, items: day },
          },
        },
      },
      needsAttention: {
        type: 'object',
        properties: {
          minRate: { type: 'number', example: 80, description: 'min_attendance_rate in Settings' },
          lowAttendance: counted({
            type: 'object',
            properties: {
              traineeId: { type: 'integer', example: 24 },
              fullName: { type: 'string', example: 'Bilal Odeh' },
              cohortId: { type: 'integer', example: 4 },
              cohortNumber: { type: 'integer', example: 4 },
              rate: { type: 'number', example: 40, description: 'One decimal' },
            },
          }),
          absenceRequests: counted({
            type: 'object',
            properties: {
              absenceRequestId: { type: 'integer' },
              traineeId: { type: 'integer' },
              fullName: { type: 'string' },
              startDate: { type: 'string', format: 'date' },
              endDate: { type: 'string', format: 'date' },
            },
          }),
          waitingForMatching: {
            ...counted({
              type: 'object',
              properties: {
                hiringRequestId: { type: 'integer' },
                companyName: { type: 'string' },
                roleTitle: { type: 'string' },
                developersNeeded: { type: 'integer' },
                status: { type: 'string', enum: ['Open', 'Matching'] },
              },
            }),
            nullable: true,
            description: 'Director only',
          },
        },
      },
      recentPlacements: {
        type: 'array',
        nullable: true,
        maxItems: 5,
        description: 'Director only. The latest placements, newest first',
        items: {
          type: 'object',
          properties: {
            placementId: { type: 'integer' },
            traineeId: { type: 'integer' },
            fullName: { type: 'string' },
            companyName: { type: 'string' },
            startDate: { type: 'string', format: 'date' },
            outcome: { type: 'string', enum: ['InInternship', 'Kept', 'NotKept', 'Left'] },
          },
        },
      },
    },
  },
}

export const overviewPaths = {
  '/overview': {
    get: {
      tags: ['Overview'],
      summary: 'How The Digital Hub is doing today (director and admin)',
      description:
        'Every number is counted from the existing tables, all in one snapshot. The admin gets ' +
        'openHiringRequests, placedThisYear, needsAttention.waitingForMatching and ' +
        'recentPlacements as null. A trainer, the employment officer or a trainee gets 403.',
      responses: {
        200: {
          description: 'The overview',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { $ref: '#/components/schemas/Overview' } },
              },
            },
          },
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
      },
    },
  },
}
