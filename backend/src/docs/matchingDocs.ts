// Swagger docs for the matching module: run AI matching and read the ranked list (SCRUM-34).

const groups = ['A', 'B', 'C']
const matchStatuses = ['Suggested', 'Removed', 'Sent', 'Accepted', 'NotAccepted']
const requestIdParameter = { $ref: '#/components/parameters/Id' }

const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
  404: { $ref: '#/components/responses/NotFound' },
}

export const matchingSchemas = {
  MatchingRequest: {
    type: 'object',
    properties: {
      hiringRequestId: { type: 'integer', example: 6 },
      companyName: { type: 'string', example: 'Byblos Digital Agency' },
      companyField: { type: 'string', nullable: true, example: 'Digital agency' },
      roleTitle: { type: 'string', example: 'Frontend developer' },
      developersNeeded: { type: 'integer', example: 1 },
      deadline: { type: 'string', format: 'date', nullable: true },
      status: {
        type: 'string',
        enum: ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled'],
        example: 'Matching',
      },
      jdText: { type: 'string', nullable: true },
      jdUrl: { type: 'string', example: '/api/hiring-requests/6/jd' },
    },
  },
  Match: {
    type: 'object',
    properties: {
      matchId: { type: 'integer', example: 19 },
      traineeId: { type: 'integer', example: 12 },
      fullName: { type: 'string', example: 'Jeneen Abou Laila' },
      cohortNumber: { type: 'integer', nullable: true, example: 4 },
      trackName: { type: 'string', nullable: true, example: 'Full stack' },
      source: { type: 'string', enum: ['AI', 'Lead'], example: 'AI' },
      status: { type: 'string', enum: matchStatuses, example: 'Suggested' },
      aiScore: { type: 'integer', nullable: true, minimum: 0, maximum: 100, example: 92 },
      aiReason: { type: 'string', nullable: true, example: 'React, CSS and Figma fit the JD.' },
      group: {
        type: 'string',
        enum: groups,
        description:
          'A: never sent to a company. B: sent before, not accepted. C: waiting for another company now.',
        example: 'A',
      },
      waitingFor: { type: 'string', nullable: true, example: null },
      attendanceRate: { type: 'integer', nullable: true, example: 96 },
      averageGrade: { type: 'integer', nullable: true, example: 83 },
      skills: {
        type: 'array',
        items: { type: 'string' },
        example: ['React', 'Node.js', 'SQL'],
        description: "The trainee's skills from their profile.",
      },
      jdSkills: {
        type: 'array',
        items: { type: 'string' },
        example: ['React'],
        description: 'The skills of this trainee that the JD names, as whole words.',
      },
      sentAt: { type: 'string', nullable: true },
      answeredAt: { type: 'string', nullable: true },
      createdAt: { type: 'string' },
    },
  },
  MatchingList: {
    type: 'object',
    properties: {
      request: { $ref: '#/components/schemas/MatchingRequest' },
      matches: {
        type: 'array',
        description:
          'In the order the lead sees: strong fits never sent first, then strong fits sent before, ' +
          'weaker fits, trainees waiting for another company, trainees the lead added, then removed. ' +
          'Inside each band, attendance under 80% goes lower.',
        items: { $ref: '#/components/schemas/Match' },
      },
    },
  },
}

const listResponse = (schema: object) => ({
  content: {
    'application/json': { schema: { type: 'object', properties: { data: schema } } },
  },
})

export const matchingPaths = {
  '/hiring-requests/{id}/matches': {
    get: {
      tags: ['AI matching'],
      summary: 'The ranked list of a hiring request (director and lead trainer)',
      parameters: [requestIdParameter],
      responses: {
        200: {
          description: 'The request and its matches, ranked',
          ...listResponse({ $ref: '#/components/schemas/MatchingList' }),
        },
        ...errors,
      },
    },
  },
  '/hiring-requests/{id}/matching/run': {
    post: {
      tags: ['AI matching'],
      summary: 'Run AI matching (director and lead trainer)',
      description:
        'Picks who can be matched (active, in training or graduated, never had a placement, not ' +
        'already on this request), sends up to 20 anonymous profiles (T1, T2..., no names or ' +
        'contact details) with the JD to OpenAI, and saves the best (trainees needed + 2) as Suggested ' +
        'matches with a score and a reason. If the AI fails, the rules score the list and run.message says so. Running ' +
        'again replaces the AI suggestions and keeps the trainees the lead added or removed. The ' +
        'request becomes Matching. At most 20 runs per 15 minutes.',
      parameters: [requestIdParameter],
      responses: {
        200: {
          description: 'The new ranked list, and how the run went',
          ...listResponse({
            allOf: [
              { $ref: '#/components/schemas/MatchingList' },
              {
                type: 'object',
                properties: {
                  run: {
                    type: 'object',
                    properties: {
                      usedAi: { type: 'boolean', example: true },
                      candidates: { type: 'integer', example: 20 },
                      suggested: {
                        type: 'integer',
                        description: 'The best (trainees needed + 2) are saved',
                        example: 5,
                      },
                      message: {
                        type: 'string',
                        nullable: true,
                        example: "The AI didn't answer, so this list uses the matching rules only.",
                      },
                    },
                  },
                },
              },
            ],
          }),
        },
        ...errors,
        409: { $ref: '#/components/responses/Conflict' },
        429: { description: 'Too many matching runs. Wait 15 minutes and try again.' },
      },
    },
  },
}
