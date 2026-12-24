// Swagger docs for the matching module: run AI matching and read the ranked list (SCRUM-34),
// then edit the list and read each trainee's CV (SCRUM-35), and send it (SCRUM-36).

const groups = ['A', 'B', 'C']
const matchStatuses = ['Suggested', 'Removed', 'Sent', 'Accepted', 'NotAccepted']
const requestIdParameter = { $ref: '#/components/parameters/Id' }

const traineeIdParameter = {
  name: 'traineeId',
  in: 'path',
  required: true,
  schema: { type: 'integer', minimum: 1 },
  example: 12,
}

const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
  404: { $ref: '#/components/responses/NotFound' },
}

// One optional query parameter
function query(name: string, schema: Record<string, unknown>, description: string) {
  return { name, in: 'query', required: false, schema, description }
}

const skillsLists = {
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
      attendanceRate: {
        type: 'number',
        nullable: true,
        example: 96.4,
        description: 'The shared rule: excused days left out, one decimal',
      },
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
  AddableTrainee: {
    type: 'object',
    properties: {
      traineeId: { type: 'integer', example: 12 },
      fullName: { type: 'string', example: 'Jeneen Abou Laila' },
      cohortId: { type: 'integer', example: 4 },
      cohortNumber: { type: 'integer', nullable: true, example: 4 },
      trackName: { type: 'string', nullable: true, example: 'Full stack' },
      group: { type: 'string', enum: groups, example: 'A' },
      waitingFor: { type: 'string', nullable: true, example: null },
      attendanceRate: {
        type: 'number',
        nullable: true,
        example: 96.4,
        description: 'The shared rule: excused days left out, one decimal',
      },
      averageGrade: { type: 'integer', nullable: true, example: 83 },
      ...skillsLists,
    },
  },
  TraineeMatchProfile: {
    type: 'object',
    properties: {
      traineeId: { type: 'integer', example: 12 },
      fullName: { type: 'string', example: 'Jeneen Abou Laila' },
      email: { type: 'string', example: 'jeneen.aboulaila@digitalhub.test' },
      phone: { type: 'string', nullable: true, example: '+961 70 123 456' },
      githubUrl: { type: 'string', nullable: true, example: 'https://github.com/jeneen' },
      bio: { type: 'string', nullable: true },
      cvText: {
        type: 'string',
        nullable: true,
        description: 'The text read from the CV when it was uploaded, at most 20,000 characters.',
      },
      cvUrl: {
        type: 'string',
        nullable: true,
        example: '/api/hiring-requests/5/trainees/12/cv',
        description: 'The PDF through the matching route, or null when no file was uploaded.',
      },
      cohortNumber: { type: 'integer', nullable: true, example: 4 },
      trackName: { type: 'string', nullable: true, example: 'Full stack' },
      ...skillsLists,
    },
  },
  MatchingList: {
    type: 'object',
    properties: {
      request: { $ref: '#/components/schemas/MatchingRequest' },
      minRate: {
        type: 'number',
        example: 80,
        description:
          'min_attendance_rate in Settings: under it a trainee ranks lower and is flagged',
      },
      matches: {
        type: 'array',
        description:
          'In the order the lead sees: strong fits never sent first, then strong fits sent before, ' +
          'weaker fits, trainees waiting for another company, trainees the lead added, then removed. ' +
          'Inside each band, attendance under the minimum (minRate) goes lower.',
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
    post: {
      tags: ['AI matching'],
      summary: 'Add a trainee the AI missed (director and lead trainer)',
      description:
        'Adds the trainee as Suggested with Source = Lead and no score or reason. Only an active ' +
        'trainee in training or graduated who never had an internship can be added, while the request ' +
        'is Open or Matching. An Open request becomes Matching.',
      parameters: [requestIdParameter],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['traineeId'],
              additionalProperties: false,
              properties: { traineeId: { type: 'integer', minimum: 1, example: 12 } },
            },
          },
        },
      },
      responses: {
        201: {
          description: 'The trainee was added; the new ranked list',
          ...listResponse({ $ref: '#/components/schemas/MatchingList' }),
        },
        ...errors,
        409: {
          description:
            '"This trainee is already on the list.", "This trainee is under Removed. Put them back ' +
            'from there." or the list was already sent.',
        },
      },
    },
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
  '/matches/{id}': {
    patch: {
      tags: ['AI matching'],
      summary: 'Take a trainee off the list, or put them back (director and lead trainer)',
      description:
        'Removed takes the trainee off the list; Suggested puts them back. Only Suggested and Removed ' +
        'matches change here, while the request is Open or Matching. Asking for the status the match ' +
        'already has changes nothing.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['status'],
              additionalProperties: false,
              properties: { status: { type: 'string', enum: ['Removed', 'Suggested'] } },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'The new ranked list',
          ...listResponse({ $ref: '#/components/schemas/MatchingList' }),
        },
        ...errors,
        409: {
          description:
            '"This trainee was already sent to the company, so they stay on the list." or the list ' +
            'was already sent.',
        },
      },
    },
  },
  '/hiring-requests/{id}/trainees': {
    get: {
      tags: ['AI matching'],
      summary: 'Trainees the lead can add to this list, with filters (director and lead trainer)',
      description:
        'Active trainees in training or graduated, who never had an internship and are not on this ' +
        'request in any way, ranked like the AI picks them: never sent first, then the JD skills, ' +
        'attendance and grades. The add box (SCRUM-35) gets the first 20; the All trainees panel ' +
        '(SCRUM-102) asks for everyone with limit and filters. Every filter is optional, and a blank ' +
        'one is no filter. Text is matched as typed, any case, anywhere (% and _ are just text). ' +
        'total counts the trainees that pass the filters, matchable counts everyone before them, ' +
        'and cohorts lists where those come from, so the cohort choices never shrink.',
      parameters: [
        requestIdParameter,
        query('search', { type: 'string', maxLength: 100 }, 'Part of a name or a skill, ex: react'),
        query('cohortId', { type: 'integer', minimum: 1 }, 'Only this cohort'),
        query('skill', { type: 'string', maxLength: 50 }, 'Part of a skill, ex: react'),
        query(
          'minAttendance',
          { type: 'number', minimum: 0, maximum: 100 },
          'Only trainees with at least this attendance rate, up to 4 decimals (the minimum from Settings is sent as it is). Those with no days yet are left out.',
        ),
        query(
          'neverSent',
          { type: 'string', enum: ['true', 'false'] },
          'true: only trainees never sent to a company. false: no filter.',
        ),
        query(
          'limit',
          { type: 'integer', minimum: 1, maximum: 200, default: 20 },
          'How many come back',
        ),
      ],
      responses: {
        200: {
          description: 'The trainees, best first',
          ...listResponse({
            type: 'object',
            properties: {
              trainees: { type: 'array', items: { $ref: '#/components/schemas/AddableTrainee' } },
              total: { type: 'integer', example: 12 },
              matchable: { type: 'integer', example: 31 },
              minRate: {
                type: 'number',
                example: 80,
                description: 'min_attendance_rate in Settings',
              },
              cohorts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    cohortId: { type: 'integer', example: 4 },
                    cohortNumber: { type: 'integer', nullable: true, example: 4 },
                    trackName: { type: 'string', nullable: true, example: 'Full stack' },
                    trainees: { type: 'integer', example: 14 },
                  },
                },
              },
            },
          }),
        },
        ...errors,
      },
    },
  },
  '/hiring-requests/{id}/trainees/{traineeId}': {
    get: {
      tags: ['AI matching'],
      summary:
        "One trainee's profile and CV for the panel next to the list (director and lead trainer)",
      parameters: [requestIdParameter, traineeIdParameter],
      responses: {
        200: {
          description: 'The profile, the CV text, and the skills this JD names',
          ...listResponse({ $ref: '#/components/schemas/TraineeMatchProfile' }),
        },
        ...errors,
      },
    },
  },
  '/hiring-requests/{id}/trainees/{traineeId}/cv': {
    get: {
      tags: ['AI matching'],
      summary: "Open one trainee's CV PDF while matching (director and lead trainer)",
      description:
        'The lead can open the CV of any trainee, whatever cohort they were in. The trainees ' +
        "module's /trainees/{id}/cv only serves a trainer the trainees of their own cohorts.",
      parameters: [requestIdParameter, traineeIdParameter],
      responses: {
        200: {
          description: 'The PDF, shown in the browser',
          content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
        },
        ...errors,
      },
    },
  },
  '/hiring-requests/{id}/matching/send': {
    post: {
      tags: ['AI matching'],
      summary: 'Send the final list to the employment officer (director and lead trainer)',
      description:
        'The lead sends the trainees they confirmed in the dialog. In one transaction every ' +
        'Suggested trainee becomes Sent (SentAt = now) and the request becomes Sent; the ' +
        'employment officer then takes the list to the company and records each answer. ' +
        'traineeIds must be exactly the Suggested trainees at that moment, in any order: if ' +
        'someone added, removed or swapped a trainee after the dialog opened, nothing is sent ' +
        '(409) and the lead checks the list again. The trainees and their enrollments are locked ' +
        "while sending, so a placement, a closed account or a drop can't slip in between. " +
        'Removed trainees are never sent.',
      parameters: [requestIdParameter],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['traineeIds'],
              additionalProperties: false,
              properties: {
                traineeIds: {
                  type: 'array',
                  minItems: 1,
                  uniqueItems: true,
                  items: { type: 'integer', minimum: 1 },
                  example: [16, 17, 18],
                  description:
                    'The trainees shown in the confirm dialog: whole number ids, each once.',
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description: 'The sent list, read only from now on, and how many were sent',
          ...listResponse({
            allOf: [
              { $ref: '#/components/schemas/MatchingList' },
              { type: 'object', properties: { sent: { type: 'integer', example: 3 } } },
            ],
          }),
        },
        400: {
          description:
            'A bad traineeIds: missing, empty, not whole numbers, or a trainee twice. There is no ' +
            'upper limit, as the BRD sets none on matches per request.',
        },
        401: { $ref: '#/components/responses/Unauthorized' },
        403: { $ref: '#/components/responses/Forbidden' },
        404: { $ref: '#/components/responses/NotFound' },
        409: {
          description:
            '"The list changed since you opened it. Check the names and send again." (also when ' +
            'everyone was removed or nobody is Suggested any more), "This list ' +
            'was already sent.", the request is closed or cancelled, or a trainee on the list ' +
            "can't be matched any more. Nothing is sent.",
        },
      },
    },
  },
}
