const id = {
  type: 'integer',
  minimum: 1,
  maximum: 2147483647,
}

const date = {
  type: 'string',
  format: 'date',
}

const outcome = {
  type: 'string',
  enum: ['InInternship', 'Kept', 'NotKept', 'Left'],
  example: 'InInternship',
}

const traineeProperties = {
  traineeId: { ...id, example: 37 },
  traineeName: { type: 'string', example: 'Karim Aoun' },
  cohortId: { ...id, nullable: true, example: 2 },
  cohortNumber: { ...id, nullable: true, example: 2 },
  trackId: {
    ...id,
    nullable: true,
    example: 1,
  },
  trackName: {
    type: 'string',
    nullable: true,
    example: 'Full stack',
  },
}

const companyProperties = {
  matchId: { ...id, example: 4 },
  hiringRequestId: { ...id, example: 2 },
  companyId: { ...id, example: 3 },
  companyName: { type: 'string', example: 'Phoenician Pay' },
  roleTitle: {
    type: 'string',
    example: 'Junior backend developer',
  },
}

const placementProperties = {
  placementId: { ...id, example: 3 },
  startDate: { ...date, example: '2026-06-15' },
  endDate: {
    ...date,
    nullable: true,
    example: '2026-12-11',
  },
  outcome,
}

// Each board column contains its items and their count.
function placementGroup(schemaName: string) {
  return {
    type: 'object',
    required: ['count', 'items'],
    properties: {
      count: { type: 'integer', minimum: 0 },
      items: {
        type: 'array',
        items: {
          $ref: `#/components/schemas/${schemaName}`,
        },
      },
    },
  }
}

export const placementSchemas = {
  TraineeHome: {
    type: 'object',
    required: [
      'fullName',
      'cohortName',
      'today',
      'rate',
      'minRate',
      'pendingAbsenceRequests',
      'placement',
    ],
    properties: {
      fullName: { type: 'string' },
      cohortName: { type: 'string', nullable: true, example: 'Cohort 4' },
      today: {
        type: 'object',
        nullable: true,
        properties: {
          status: { type: 'string', enum: ['Present', 'Late', 'Absent', 'Excused'] },
          mode: { type: 'string', enum: ['Onsite', 'Remote'] },
        },
      },
      rate: { type: 'number', nullable: true, minimum: 0, maximum: 100 },
      minRate: { type: 'number', minimum: 0, maximum: 100 },
      pendingAbsenceRequests: { type: 'integer', minimum: 0 },
      placement: {
        type: 'object',
        properties: {
          stage: { type: 'string', enum: ['NotMatched', 'Matched', 'Working', 'Finished'] },
          companyName: { type: 'string', nullable: true },
        },
      },
    },
  },
  MatchAnswerBody: {
    type: 'object',
    additionalProperties: false,
    required: ['answer'],
    properties: {
      answer: { type: 'string', enum: ['Accepted', 'NotAccepted'] },
      startDate: { ...date, nullable: true, description: 'Required for Accepted.' },
    },
  },
  SentMatch: {
    type: 'object',
    properties: {
      matchId: id,
      hiringRequestId: id,
      traineeId: id,
      traineeName: { type: 'string' },
      status: { type: 'string', enum: ['Sent', 'Accepted', 'NotAccepted'] },
      sentAt: { type: 'string' },
      answeredAt: { type: 'string', nullable: true },
      placementId: { ...id, nullable: true },
      startDate: { ...date, nullable: true },
    },
  },
  PlacementOutcome: outcome,

  NotMatchedTrainee: {
    type: 'object',
    properties: {
      ...traineeProperties,
      enrollmentStatus: {
        type: 'string',
        enum: ['InTraining', 'Graduated'],
        example: 'Graduated',
      },
    },
  },

  MatchedTrainee: {
    type: 'object',
    properties: {
      ...traineeProperties,
      ...companyProperties,
      sentAt: {
        type: 'string',
        example: '2026-12-12 10:00:00',
      },
    },
  },

  WorkingTrainee: {
    type: 'object',
    properties: {
      ...traineeProperties,
      ...companyProperties,
      ...placementProperties,
    },
  },

  PlacementOverview: {
    type: 'object',
    required: ['notMatched', 'matched', 'working'],
    properties: {
      notMatched: placementGroup('NotMatchedTrainee'),
      matched: placementGroup('MatchedTrainee'),
      working: placementGroup('WorkingTrainee'),
    },
  },

  PlacementRecord: {
    type: 'object',
    properties: {
      ...placementProperties,
      matchId: { ...id, example: 4 },
      updatedAt: {
        type: 'string',
        example: '2026-12-20 10:00:00',
      },
    },
  },

  PlacementOutcomeBody: {
    type: 'object',
    additionalProperties: false,
    required: ['outcome'],
    properties: {
      outcome,
      endDate: {
        ...date,
        nullable: true,
        description:
          'Required for Left and NotKept. Must be on or after the start date. ' +
          'Omitting the field or sending null clears the end date.',
        example: '2026-12-20',
      },
    },
  },
}

function dataResponse(description: string, schema: object) {
  return {
    description,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          properties: { data: schema },
        },
      },
    },
  }
}

const commonErrors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
}

export const placementPaths = {
  '/me/home': {
    get: {
      tags: ['Placements'],
      summary: 'Read the signed-in trainee home',
      description:
        "Trainee only. Returns the signed-in trainee's own latest cohort, today in Beirut, " +
        'attendance rate, pending requests and placement stage. Finished indicates a historical placement. ' +
        'No trainee id is used from the request.',
      responses: {
        200: dataResponse('Trainee home', { $ref: '#/components/schemas/TraineeHome' }),
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/hiring-requests/{id}/sent-matches': {
    get: {
      tags: ['Placements'],
      summary: 'List sent trainees and their answers',
      description:
        'Only Sent, Accepted and NotAccepted matches. Director and Employment Officer only.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: dataResponse('Sent matches', {
          type: 'array',
          items: { $ref: '#/components/schemas/SentMatch' },
        }),
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
  '/matches/{id}/answer': {
    patch: {
      tags: ['Placements'],
      summary: 'Record a company answer',
      description:
        'Answer once. Acceptance creates a placement. The last answer closes the request. Director and Employment Officer only.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: {
        required: true,
        content: {
          'application/json': { schema: { $ref: '#/components/schemas/MatchAnswerBody' } },
        },
      },
      responses: {
        200: dataResponse('Company answer recorded', { $ref: '#/components/schemas/SentMatch' }),
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/placements/overview': {
    get: {
      tags: ['Placements'],
      summary: 'Get the placement overview',
      description:
        'Returns three columns with their items and counts. ' +
        'Not matched includes trainees in training or graduated without a Sent or Accepted match and without a placement. ' +
        'Matched includes unanswered Sent matches. ' +
        'Working includes only placements with InInternship or Kept outcomes. Historical placements are preserved. ' +
        'Available to Director and Employment Officer.',
      parameters: [
        {
          name: 'cohortId',
          in: 'query',
          schema: id,
          description: "Filter by the trainee's latest enrollment cohort.",
        },
        {
          name: 'trackId',
          in: 'query',
          schema: id,
          description: "Filter by the trainee's latest cohort track.",
        },
      ],
      responses: {
        200: dataResponse('Placement overview', {
          $ref: '#/components/schemas/PlacementOverview',
        }),
        ...commonErrors,
      },
    },
  },

  '/placements/{id}': {
    put: {
      tags: ['Placements'],
      summary: 'Update a placement outcome',
      description:
        'Updates the outcome, end date and modification time. ' +
        'An end date is required for Left and NotKept. ' +
        'The end date cannot be before the start date. ' +
        'Available to Director and Employment Officer.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              $ref: '#/components/schemas/PlacementOutcomeBody',
            },
          },
        },
      },
      responses: {
        200: dataResponse('Placement outcome updated', {
          $ref: '#/components/schemas/PlacementRecord',
        }),
        409: { $ref: '#/components/responses/Conflict' },
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
