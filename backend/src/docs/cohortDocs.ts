// Swagger docs for the cohorts module: tracks, cohorts and cohort staff.

export const trackSchemas = {
  Track: {
    type: 'object',
    properties: {
      trackId: { type: 'integer', example: 1 },
      trackName: { type: 'string', example: 'Full stack' },
      isCohortTrack: {
        type: 'boolean',
        description: 'True for a track a whole cohort studies (Full stack, Mobile development)',
        example: true,
      },
    },
  },
}

export const trackPaths = {
  '/tracks': {
    get: {
      tags: ['Tracks'],
      summary: 'List the tracks',
      parameters: [{ $ref: '#/components/parameters/Search' }],
      responses: {
        200: {
          description: 'All tracks, or the ones that match the search',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { type: 'array', items: { $ref: '#/components/schemas/Track' } },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/tracks/{id}': {
    get: {
      tags: ['Tracks'],
      summary: 'Get one track',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: {
          description: 'The track',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { $ref: '#/components/schemas/Track' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}

const statuses = ['Upcoming', 'InTraining', 'Closed']
const positions = ['Lead', 'Instructor', 'Assistant']
const cohortTags = ['Cohorts']

const cohortResponse = {
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { $ref: '#/components/schemas/CohortDetail' } },
      },
    },
  },
}

const readErrors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
}

const cohortBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        required: ['cohortNumber', 'trackId', 'startDate', 'endDate', 'status'],
        properties: {
          cohortNumber: { type: 'integer', minimum: 1, example: 6 },
          trackId: {
            type: 'integer',
            description: 'A cohort track (Full stack or Mobile development). A subject gives 400.',
            example: 2,
          },
          startDate: { type: 'string', format: 'date', example: '2027-08-02' },
          endDate: { type: 'string', format: 'date', example: '2027-11-26' },
          status: { type: 'string', enum: statuses, example: 'Upcoming' },
        },
      },
    },
  },
}

const cohortIdParameter = { $ref: '#/components/parameters/Id' }

export const cohortSchemas = {
  Cohort: {
    type: 'object',
    properties: {
      cohortId: { type: 'integer', example: 4 },
      cohortNumber: { type: 'integer', example: 4 },
      trackId: { type: 'integer', example: 1 },
      trackName: { type: 'string', example: 'Full stack' },
      startDate: { type: 'string', format: 'date', example: '2026-10-15' },
      endDate: { type: 'string', format: 'date', example: '2027-02-12' },
      status: { type: 'string', enum: statuses, example: 'InTraining' },
      traineeCount: { type: 'integer', example: 18 },
      leadTrainer: {
        type: 'string',
        nullable: true,
        description: "The Lead on the cohort's own track",
        example: 'Rim Al Mahmoud',
      },
      averageAttendance: {
        type: 'number',
        nullable: true,
        description:
          "Every trainee's counted days added together: (Present + Late) out of the days recorded while enrolled, excused left out, one decimal. Null before the first day.",
        example: 89.5,
      },
    },
  },
  CohortStaffMember: {
    type: 'object',
    properties: {
      cohortStaffId: { type: 'integer', example: 11 },
      userId: { type: 'integer', example: 3 },
      fullName: { type: 'string', example: 'Rim Al Mahmoud' },
      trackId: { type: 'integer', example: 1 },
      trackName: { type: 'string', example: 'Full stack' },
      position: { type: 'string', enum: positions, example: 'Lead' },
    },
  },
  CohortTrainee: {
    type: 'object',
    properties: {
      enrollmentId: { type: 'integer', example: 1 },
      userId: { type: 'integer', example: 10 },
      fullName: { type: 'string', example: 'Mohammad Kassem' },
      email: { type: 'string', example: 'mohammad.kassem@digitalhub.test' },
      status: {
        type: 'string',
        enum: ['Enrolled', 'InTraining', 'Graduated', 'Dropped'],
        example: 'InTraining',
      },
      joinedAt: { type: 'string', format: 'date', example: '2026-10-15' },
      attendanceRate: {
        type: 'number',
        nullable: true,
        description:
          '(Present + Late) out of the days recorded while enrolled, excused days left out, one decimal (db/attendanceRate.ts). Null before the first day.',
        example: 89.5,
      },
    },
  },
  CohortDetail: {
    allOf: [
      { $ref: '#/components/schemas/Cohort' },
      {
        type: 'object',
        properties: {
          staff: { type: 'array', items: { $ref: '#/components/schemas/CohortStaffMember' } },
          trainees: { type: 'array', items: { $ref: '#/components/schemas/CohortTrainee' } },
          minRate: { type: 'number', example: 80, description: 'min_attendance_rate in Settings' },
        },
      },
    ],
  },
}

export const cohortPaths = {
  '/cohorts': {
    get: {
      tags: cohortTags,
      summary: 'List the cohorts',
      description:
        'Director and admin see every cohort, a trainer only the ones they teach in. ' +
        'The counts, the lead trainer and the average attendance come from the database.',
      parameters: [
        { name: 'status', in: 'query', schema: { type: 'string', enum: statuses } },
        { name: 'trackId', in: 'query', schema: { type: 'integer', example: 1 } },
      ],
      responses: {
        200: {
          description: 'The cohorts, newest first',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { type: 'array', items: { $ref: '#/components/schemas/Cohort' } },
                },
              },
            },
          },
        },
        ...readErrors,
      },
    },
    post: {
      tags: cohortTags,
      summary: 'Create a cohort (director only)',
      description: 'A cohort can be created before any trainee is accepted.',
      requestBody: cohortBody,
      responses: {
        201: { description: 'The new cohort', ...cohortResponse },
        ...readErrors,
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/cohorts/{id}': {
    get: {
      tags: cohortTags,
      summary: 'Get one cohort with its staff and trainees',
      description: "A trainer asking for another trainer's cohort gets 404.",
      parameters: [cohortIdParameter],
      responses: {
        200: { description: 'The cohort', ...cohortResponse },
        ...readErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    put: {
      tags: cohortTags,
      summary: 'Change a cohort (director only)',
      description: "The track can't change once the cohort has trainees (409).",
      parameters: [cohortIdParameter],
      requestBody: cohortBody,
      responses: {
        200: { description: 'The changed cohort', ...cohortResponse },
        ...readErrors,
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/cohorts/{id}/staff': {
    post: {
      tags: cohortTags,
      summary: 'Assign a trainer to a cohort and track (director only)',
      description:
        'Only an active trainer can be assigned. The same person twice on the same track, ' +
        'or a second Lead on one track, gives 409.',
      parameters: [cohortIdParameter],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['userId', 'trackId', 'position'],
              properties: {
                userId: { type: 'integer', example: 3 },
                trackId: { type: 'integer', example: 1 },
                position: { type: 'string', enum: positions, example: 'Lead' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'The cohort with its new staff', ...cohortResponse },
        ...readErrors,
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/cohorts/{id}/staff/{cohortStaffId}': {
    delete: {
      tags: cohortTags,
      summary: 'Remove a trainer from a cohort (director only)',
      parameters: [
        cohortIdParameter,
        {
          name: 'cohortStaffId',
          in: 'path',
          required: true,
          schema: { type: 'integer', minimum: 1 },
        },
      ],
      responses: {
        200: { description: 'The cohort without that person', ...cohortResponse },
        ...readErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
