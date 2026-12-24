// Trainees module: Documents profile and CV endpoints.
const tags = ['Trainees']
const parameters = [{ $ref: '#/components/parameters/Id' }]
const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
  404: { $ref: '#/components/responses/NotFound' },
}
const text = { type: 'string', nullable: true }
const fields = { phone: text, githubUrl: text, bio: text, skills: text }
const links = {
  linkedinUrl: {
    ...text,
    maxLength: 255,
    description: 'https://linkedin.com/in/name, with or without www. Empty means none.',
  },
  portfolioUrl: { ...text, maxLength: 255, description: 'Any https:// address. Empty means none.' },
}
const cv = { cvFileName: text, warning: text }
const pdf = { type: 'string', format: 'binary' }

function success(properties: object) {
  const data = { type: 'object', properties }
  const schema = { type: 'object', properties: { data } }
  return { description: 'Success', content: { 'application/json': { schema } } }
}

const profile = success({
  userId: { type: 'integer' },
  fullName: { type: 'string' },
  email: { type: 'string' },
  ...fields,
  ...links,
  ...cv,
})

const upload = {
  tags,
  description: 'One PDF up to 5 MB. A scan is saved with a warning.',
  requestBody: {
    required: true,
    content: {
      'multipart/form-data': {
        schema: { type: 'object', required: ['cv'], properties: { cv: pdf } },
      },
    },
  },
  responses: { 200: success(cv), ...errors, 413: { $ref: '#/components/responses/TooLarge' } },
}

export const profilePaths = {
  '/me/profile': {
    get: { tags, summary: 'Read my profile', responses: { 200: profile, ...errors } },
    put: {
      tags,
      summary: 'Update my profile',
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: Object.keys(fields),
              properties: {
                ...fields,
                ...links,
                bio: { ...text, maxLength: 1000 },
                skills: { ...text, maxLength: 500 },
              },
              additionalProperties: false,
            },
          },
        },
      },
      responses: { 200: profile, ...errors },
    },
  },
  '/me/cv': { post: { ...upload, summary: 'Upload or replace my CV' } },
  '/trainees/{id}/cv': {
    post: { ...upload, parameters, summary: 'Upload a CV for a trainee' },
    get: {
      tags,
      parameters,
      summary: 'Read a private CV',
      description:
        'The trainee, the director, the admin, a trainer of one of their cohorts, and the employment officer once the trainee was sent to a company. Anyone else gets 404.',
      responses: {
        200: { description: 'CV', content: { 'application/pdf': { schema: pdf } } },
        ...errors,
      },
    },
  },
}
