import { MATCHING_STATUSES } from '../modules/trainees/traineeSchema'

const tags = ['Trainees']
const id = { type: 'integer', minimum: 1 }
const text = { type: 'string' }
const optionalText = { ...text, nullable: true }
const date = { ...text, format: 'date' }
const rate = { type: 'number', nullable: true, minimum: 0, maximum: 100 }
const status = { ...text, enum: ['Enrolled', 'InTraining', 'Graduated', 'Dropped'] }
const identity = { userId: id, fullName: text, email: { ...text, format: 'email' } }
const enrollment = {
  enrollmentId: id,
  cohortId: id,
  cohortNumber: id,
  joinedAt: date,
  leftAt: { ...date, nullable: true },
  status,
  attendanceRate: rate,
  absenceRate: {
    ...rate,
    description: 'Absent days (a missing mark counts) out of the days recorded, excused left out',
  },
  belowMinimum: {
    type: 'boolean',
    description: 'The attendance rate is under min_attendance_rate in Settings',
  },
}
const matching = {
  matchingStatus: {
    ...text,
    enum: [...MATCHING_STATUSES],
    description:
      'Placement first (Working is InInternship or Kept, then NotKept, Left), then Waiting ' +
      '(a Sent match), OnList (Suggested on an Open or Matching request), NotAccepted, NeverSent.',
  },
  company: {
    ...optionalText,
    description: 'The company for NotAccepted, Working, NotKept and Left; null otherwise',
  },
}
const profile = {
  ...identity,
  phone: optionalText,
  githubUrl: optionalText,
  linkedinUrl: optionalText,
  portfolioUrl: optionalText,
  bio: optionalText,
  skills: optionalText,
  cvFileName: optionalText,
  placementStatus: optionalText,
  enrollmentHistory: { type: 'array', items: { type: 'object', properties: enrollment } },
  attendanceRate: rate,
  absenceRate: rate,
  belowMinimum: { type: 'boolean' },
  minRate: { type: 'number', example: 80, description: 'min_attendance_rate in Settings' },
  ...matching,
}
const listItem = {
  ...identity,
  ...enrollment,
  trackName: text,
  ...matching,
}
const flag = { ...text, enum: ['true', 'false'] }
const parameters = [{ $ref: '#/components/parameters/Id' }]
const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
}
const missing = { $ref: '#/components/responses/NotFound' }
const conflict = { $ref: '#/components/responses/Conflict' }

function success(description: string, data: object) {
  const schema = { type: 'object', required: ['data'], properties: { data } }
  return { description, content: { 'application/json': { schema } } }
}

function body(properties: Record<string, object>) {
  const schema = {
    type: 'object',
    additionalProperties: false,
    required: Object.keys(properties),
    properties,
  }
  return { required: true, content: { 'application/json': { schema } } }
}

export const traineePaths = {
  '/trainees': {
    get: {
      tags,
      summary: 'List trainees with their rates and matching status',
      description:
        'One row per trainee: their active enrollment, or the latest one. ' +
        'Trainers see only their assigned cohorts.',
      parameters: [
        { name: 'cohortId', in: 'query', schema: id },
        { $ref: '#/components/parameters/Search' },
        {
          name: 'underMinimum',
          in: 'query',
          schema: flag,
          description: 'true keeps trainees under the minimum attendance rate',
        },
        {
          name: 'matchingStatus',
          in: 'query',
          schema: { ...text, enum: [...MATCHING_STATUSES] },
        },
        {
          name: 'working',
          in: 'query',
          schema: flag,
          description: 'true keeps Working trainees, false everyone else',
        },
      ],
      responses: {
        200: {
          description: 'One row per trainee, and the attendance minimum the flags use',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['data', 'minRate'],
                properties: {
                  data: { type: 'array', items: { type: 'object', properties: listItem } },
                  minRate: {
                    type: 'number',
                    example: 80,
                    description: 'min_attendance_rate in Settings, 80 when it is missing',
                  },
                },
              },
            },
          },
        },
        ...errors,
      },
    },
    post: {
      tags,
      summary: 'Create and enroll a trainee or enroll a returning trainee',
      description: 'Director or Admin only. Returning trainees keep their account and password.',
      requestBody: body({
        fullName: { ...text, minLength: 1, maxLength: 100, example: 'Demo Trainee' },
        email: { ...identity.email, maxLength: 150, example: 'demo28@example.test' },
        temporaryPassword: {
          ...text,
          format: 'password',
          writeOnly: true,
          minLength: 1,
          description: 'Use a temporary test password. Maximum 72 bytes.',
        },
        cohortId: { ...id, example: 4 },
        joinedAt: { ...date, example: '2026-12-16' },
      }),
      responses: {
        201: success('Enrollment created', {
          type: 'object',
          properties: {
            userId: id,
            fullName: {
              ...text,
              description: 'The account name; a returning trainee keeps theirs',
            },
            cohortId: id,
            status: { ...text, enum: ['Enrolled'] },
            rejoined: {
              type: 'boolean',
              description:
                'True when a returning trainee was enrolled again with their old account',
            },
          },
        }),
        ...errors,
        409: conflict,
      },
    },
  },
  '/trainees/{id}': {
    get: {
      tags,
      summary: 'Open a trainee profile and visible enrollment history',
      parameters,
      responses: {
        200: success('Trainee profile', {
          type: 'object',
          properties: profile,
        }),
        ...errors,
        404: missing,
      },
    },
  },
  '/trainees/{id}/enrollment': {
    patch: {
      tags,
      summary: 'Update the active enrollment for a trainee',
      description: 'Director or Admin only. Dropped and Graduated close the enrollment.',
      parameters,
      requestBody: body({ status }),
      responses: {
        200: success('Enrollment updated', {
          type: 'object',
          properties: {
            traineeId: id,
            enrollmentId: id,
            status,
          },
        }),
        ...errors,
        404: missing,
        409: conflict,
      },
    },
  },
}
