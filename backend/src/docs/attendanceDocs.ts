// Attendance module: assigned cohorts, drafts, final registers and corrections.
const tags = ['Attendance']
const id = { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } }
const date = { type: 'string', format: 'date' }
const record = {
  type: 'object',
  additionalProperties: false,
  required: ['traineeId', 'status'],
  properties: {
    traineeId: { type: 'integer', minimum: 1 },
    status: { type: 'string', enum: ['Present', 'Late', 'Absent', 'Excused'] },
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
  400: { description: 'Invalid date, roster or arrival time.' },
  401: { description: 'Sign in first.' },
  403: { description: 'Only trainers take attendance.' },
  404: { description: "Not your cohort: another trainer's cohort answers as if it didn't exist." },
}
const success = { description: 'The day with its complete list of trainee names and records.' }
export const attendancePaths = {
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
}
