// Attendance module: assigned cohorts, registers, personal attendance and absence requests.
const tags = ['Attendance']
const id = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }
const date = { type: 'string', format: 'date' }

const record = {
  type: 'object',
  additionalProperties: false,
  required: ['traineeId', 'status'],
  properties: {
    traineeId: { type: 'integer', minimum: 1 },
    status: {
      type: 'string',
      enum: ['Present', 'Late', 'Absent', 'Excused'],
      description:
        'Excused only for a trainee with an approved absence request covering the date, and such a trainee stays Excused (SCRUM-98).',
    },
    arrivalTime: {
      type: 'string',
      nullable: true,
      example: '09:15',
      description: 'HH:mm required only for Late. Otherwise omit or send null.',
    },
  },
}

const requestBody = {
  required: true,
  content: {
    'application/json': {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['date', 'mode', 'records'],
        properties: {
          date,
          mode: { type: 'string', enum: ['Onsite', 'Remote'] },
          records: { type: 'array', minItems: 1, items: record },
        },
      },
    },
  },
}

const errors = {
  400: {
    description:
      'Invalid date, roster or arrival time, a holiday ("Christmas is a holiday, so attendance isn\'t taken."), or a mark against the leave rule. A row error names its row, ex: field "records.2.status" with "Excused comes only from an approved absence request." or "This trainee has an approved absence for this day." One exception: when a request was approved after the trainee was marked Present or Late that day, sending that same mark back is allowed.',
  },
  401: { description: 'Sign in first.' },
  403: { description: 'Only trainers take attendance.' },
  404: { description: "Not your cohort: another trainer's cohort answers as if it didn't exist." },
}

const success = {
  description:
    'The day with its complete list of trainee names and records. Each record has approvedLeave: true when an approved absence request covers the date, so the sheet locks that row.',
}

export const attendancePaths = {
  '/cohorts/{id}/register': {
    get: {
      tags,
      summary: 'Read a monthly attendance register for a cohort',
      description:
        'Returns days, minRate from Settings and trainees with marks keyed by date, and arrivals: the arrival time of each Late day. Rate is (Present + Late) out of the recorded days during enrollment, excused days left out, one decimal. It is null when no counted day falls within enrollment.',
      parameters: [
        id,
        {
          name: 'month',
          in: 'query',
          required: true,
          schema: {
            type: 'string',
            example: '2026-12',
            pattern: '^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$',
          },
        },
      ],
      responses: {
        200: {
          description: 'No recorded days returns empty days and trainees.',
          content: {
            'application/json': {
              example: {
                data: {
                  days: [{ date: '2026-12-01', mode: 'Remote' }],
                  minRate: 80,
                  trainees: [
                    {
                      traineeId: 24,
                      fullName: 'Bilal Odeh',
                      marks: { '2026-12-01': 'Late' },
                      arrivals: { '2026-12-01': '10:30' },
                      rate: 100,
                    },
                  ],
                },
              },
            },
          },
        },
        400: { description: 'Invalid cohort ID or month.' },
        401: errors[401],
        403: { description: 'Only directors, admins and assigned trainers can read the register.' },
        404: errors[404],
      },
    },
  },

  // SCRUM-84: personal monthly attendance.
  '/me/attendance': {
    get: {
      tags,
      summary: 'Read my monthly attendance',
      description:
        'Returns attendance for the signed-in trainee only. The trainee ID is taken from the authenticated user. Only recorded days within the enrollment period are included. The response contains daily attendance, the monthly attendance rate and the minimum rate from Settings.',
      parameters: [
        {
          name: 'month',
          in: 'query',
          required: true,
          description: 'Attendance month in YYYY-MM format.',
          schema: {
            type: 'string',
            example: '2026-12',
            pattern: '^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$',
          },
        },
      ],
      responses: {
        200: {
          description:
            'Monthly attendance returned successfully. A month without recorded days returns an empty days array and a null rate.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['data'],
                properties: {
                  data: {
                    type: 'object',
                    required: ['days', 'rate', 'minRate'],
                    properties: {
                      days: {
                        type: 'array',
                        items: {
                          type: 'object',
                          required: ['date', 'mode', 'status', 'arrivalTime'],
                          properties: {
                            date,
                            mode: {
                              type: 'string',
                              enum: ['Onsite', 'Remote'],
                            },
                            status: {
                              type: 'string',
                              nullable: true,
                              enum: ['Present', 'Late', 'Absent', 'Excused', null],
                              description: 'Null when no attendance mark exists.',
                            },
                            arrivalTime: {
                              type: 'string',
                              nullable: true,
                              example: '09:15',
                              description: 'Arrival time in HH:mm format for late trainees.',
                            },
                          },
                        },
                      },
                      rate: {
                        type: 'number',
                        nullable: true,
                        minimum: 0,
                        maximum: 100,
                        description:
                          'Monthly rate: (Present + Late) out of the recorded days, excused days left out. Null when no counted day exists.',
                      },
                      minRate: {
                        type: 'number',
                        example: 80,
                        description: 'Minimum attendance rate configured in Settings.',
                      },
                    },
                  },
                },
              },
              example: {
                data: {
                  days: [
                    {
                      date: '2026-12-01',
                      mode: 'Onsite',
                      status: 'Present',
                      arrivalTime: null,
                    },
                    {
                      date: '2026-12-02',
                      mode: 'Remote',
                      status: 'Late',
                      arrivalTime: '09:15',
                    },
                    {
                      date: '2026-12-03',
                      mode: 'Onsite',
                      status: 'Absent',
                      arrivalTime: null,
                    },
                  ],
                  rate: 66.7,
                  minRate: 80,
                },
              },
            },
          },
        },
        400: {
          description: 'Missing or invalid month. Use YYYY-MM.',
        },
        401: errors[401],
        403: {
          description: 'Only trainees can access their personal attendance.',
        },
      },
    },
  },

  '/me/attendance-cohorts': {
    get: {
      tags,
      summary: 'List my assigned cohorts and today’s date in Beirut',
      responses: {
        200: { description: 'Cohort IDs and numbers, active cohorts first.' },
        ...errors,
      },
    },
  },

  '/cohorts/{id}/attendance-days/{date}': {
    get: {
      tags,
      summary: 'Read attendance or a draft with approved absences marked Excused',
      description:
        'holiday is { date, name } when the date is a holiday (SCRUM-99), so the page shows a banner instead of the sheet, otherwise null.',
      parameters: [id, { name: 'date', in: 'path', required: true, schema: date }],
      responses: { 200: success, ...errors },
    },
  },

  '/cohorts/{id}/attendance-days': {
    post: {
      tags,
      summary: 'Take attendance once for the entire cohort',
      parameters: [id],
      requestBody,
      responses: {
        201: success,
        ...errors,
        409: { description: 'Attendance for this day is already taken.' },
      },
    },
  },

  '/attendance-days/{dayId}': {
    put: {
      tags,
      summary: 'Correct today’s attendance without changing its date',
      parameters: [{ ...id, name: 'dayId' }],
      requestBody,
      responses: { 200: success, ...errors },
    },
  },

  '/me/absence-requests': {
    post: {
      tags,
      summary: 'Submit an absence request',
      description:
        'Trainees can request an absence starting today, in the future or up to 7 days ago using Beirut time. Both dates must fall within the same enrollment period. The end date must be on or after the start date. Requests cannot be edited or cancelled.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['startDate', 'endDate', 'reason'],
              properties: {
                startDate: date,
                endDate: date,
                reason: {
                  type: 'string',
                  minLength: 10,
                  maxLength: 500,
                  example: 'I have a medical appointment.',
                },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Absence request created with Pending status.' },
        400: {
          description:
            'Invalid dates, invalid reason, start date older than 7 days or dates outside the enrollment period.',
        },
        403: { description: 'Only trainees can submit absence requests.' },
      },
    },
    get: {
      tags,
      summary: 'List my absence requests',
      responses: {
        200: { description: 'The signed-in trainee’s absence requests.' },
        401: errors[401],
        403: { description: 'Only trainees can access their own requests here.' },
      },
    },
  },

  '/absence-requests': {
    get: {
      tags,
      summary: 'List absence requests for staff',
      description:
        'Directors and admins can see all requests. Trainers can only see requests from their own cohorts.',
      parameters: [
        {
          name: 'status',
          in: 'query',
          required: false,
          schema: {
            type: 'string',
            enum: ['Pending', 'Approved', 'Rejected'],
          },
        },
        {
          name: 'cohortId',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1 },
        },
      ],
      responses: {
        200: { description: 'Absence requests matching the filters and staff permissions.' },
        400: { description: 'Invalid status or cohort ID.' },
        401: errors[401],
        403: { description: 'Only directors, admins and trainers can access this list.' },
      },
    },
  },

  '/absence-requests/{id}': {
    patch: {
      tags,
      summary: 'Approve or reject an absence request',
      description:
        'A pending request can only be reviewed once. Approval changes existing Absent records to Excused and preserves Present and Late records. Approved absences appear as Excused when taking attendance. The reviewer and review time are saved together.',
      parameters: [id],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['status'],
              properties: {
                status: {
                  type: 'string',
                  enum: ['Approved', 'Rejected'],
                },
              },
            },
          },
        },
      },
      responses: {
        200: {
          description:
            'Request reviewed successfully. Returns the decision, reviewer ID, reviewer name and review time.',
        },
        400: { description: 'Invalid request ID or decision.' },
        401: errors[401],
        403: { description: 'Only directors, admins and trainers can review requests.' },
        404: { description: 'Request not found or outside the trainer’s cohorts.' },
        409: { description: 'This request has already been reviewed.' },
      },
    },
  },

  '/holidays': {
    get: {
      tags,
      summary: 'List the holidays, by date (SCRUM-99)',
      description: 'For everyone signed in. from and to (YYYY-MM-DD, both included) are optional.',
      parameters: [
        { name: 'from', in: 'query', required: false, schema: date },
        { name: 'to', in: 'query', required: false, schema: date },
      ],
      responses: {
        200: { description: 'Holidays as { date, name }, earliest first.' },
        400: { description: 'A date is not YYYY-MM-DD, or to is before from.' },
        401: errors[401],
      },
    },
    post: {
      tags,
      summary: 'Add a holiday',
      description: 'Directors and admins only. No attendance is taken on a holiday.',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['date', 'name'],
              properties: {
                date,
                name: { type: 'string', minLength: 1, maxLength: 100, example: 'Christmas' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'The holiday as { date, name }.' },
        400: { description: 'No date, or a name that is empty or over 100 characters.' },
        401: errors[401],
        403: { description: 'Only directors and admins change the holidays.' },
        409: {
          description:
            '"This day is already a holiday." or "Attendance was already taken on this day, so it can\'t be a holiday.", both on the date field.',
        },
      },
    },
  },

  '/holidays/{date}': {
    delete: {
      tags,
      summary: 'Remove a holiday',
      description: 'Directors and admins only.',
      parameters: [{ name: 'date', in: 'path', required: true, schema: date }],
      responses: {
        200: { description: 'The removed holiday as { date, name }.' },
        400: { description: 'The date is not YYYY-MM-DD.' },
        401: errors[401],
        403: { description: 'Only directors and admins change the holidays.' },
        404: { description: "This day isn't a holiday." },
      },
    },
  },
}
