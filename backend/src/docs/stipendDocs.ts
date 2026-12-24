const month = {
  name: 'month',
  in: 'query',
  required: false,
  description: 'Defaults to the current month in Asia/Beirut.',
  schema: { type: 'string', pattern: '^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$', example: '2026-12' },
}

const responses = {
  200: {
    description: 'Read-only earnings in USD. Each day is rounded to cents before summing.',
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required: ['data'],
          properties: { data: { $ref: '#/components/schemas/Stipend' } },
        },
      },
    },
  },
  400: { description: 'Invalid month or trainee id.' },
  401: { description: 'Sign in first.' },
  403: { description: 'Role not allowed.' },
  404: { description: 'Trainee not found or outside trainer scope.' },
}

export const stipendSchemas = {
  Stipend: {
    type: 'object',
    required: [
      'month',
      'total',
      'fullDays',
      'lateDays',
      'absentDays',
      'excusedDays',
      'days',
      'partial',
    ],
    properties: {
      month: { type: 'string', example: '2026-12' },
      total: { type: 'number', minimum: 0, example: 13.39 },
      fullDays: { type: 'integer', minimum: 0, example: 1 },
      lateDays: { type: 'integer', minimum: 0, example: 1 },
      absentDays: { type: 'integer', minimum: 0 },
      excusedDays: { type: 'integer', minimum: 0 },
      partial: {
        type: 'boolean',
        description:
          'True when a trainer reads it and the trainee also had days this month in a cohort the trainer does not teach. Those days are left out. Always false for the trainee, the director and the admin.',
      },
      days: {
        type: 'array',
        items: {
          type: 'object',
          required: ['date', 'status', 'arrivalTime', 'amount'],
          properties: {
            date: { type: 'string', format: 'date' },
            status: { type: 'string', enum: ['Present', 'Late', 'Absent', 'Excused'] },
            arrivalTime: { type: 'string', nullable: true, example: '10:30' },
            amount: { type: 'number', minimum: 0, maximum: 7.5, example: 5.89 },
          },
        },
      },
    },
  },
}

export const stipendPaths = {
  '/me/stipend': {
    get: {
      tags: ['Stipend'],
      summary: 'Read my monthly stipend',
      description: 'Trainee only. Uses the signed-in user ID. No payment is made.',
      parameters: [month],
      responses,
    },
  },
  '/trainees/{id}/stipend': {
    get: {
      tags: ['Stipend'],
      summary: 'Read a trainee monthly stipend',
      description:
        'Director and admin see all enrollments. Trainers see earnings only from assigned cohorts. Employment officer gets 403.',
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
        month,
      ],
      responses,
    },
  },
}
