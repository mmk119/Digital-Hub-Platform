// Swagger docs for the staff module: staff accounts for the director and the admin.

const tags = ['Staff']
const roles = ['Director', 'Admin', 'Trainer', 'EmploymentOfficer']

const memberResponse = {
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { $ref: '#/components/schemas/StaffMember' } },
      },
    },
  },
}

const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
}

export const staffSchemas = {
  StaffMember: {
    type: 'object',
    properties: {
      userId: { type: 'integer', example: 4 },
      fullName: { type: 'string', example: 'Mohammad Dawi' },
      email: { type: 'string', example: 'mohammad.dawi@digitalhub.test' },
      role: { type: 'string', enum: roles, example: 'Trainer' },
      isActive: { type: 'boolean', example: true },
      isLead: { type: 'boolean', example: false },
      cohorts: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            cohortId: { type: 'integer', example: 4 },
            cohortNumber: { type: 'integer', example: 4 },
          },
        },
      },
    },
  },
}

export const staffPaths = {
  '/staff': {
    get: {
      tags,
      summary: 'List staff accounts (no trainees)',
      parameters: [
        { name: 'role', in: 'query', schema: { type: 'string', enum: roles } },
        { name: 'active', in: 'query', schema: { type: 'string', enum: ['true', 'false'] } },
        { $ref: '#/components/parameters/Search' },
      ],
      responses: {
        200: {
          description: 'Active accounts first, then by name',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { type: 'array', items: { $ref: '#/components/schemas/StaffMember' } },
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
      summary: 'Create a staff account',
      description: "An admin can't create a director. Give the temporary password to the person.",
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['fullName', 'email', 'role', 'temporaryPassword'],
              properties: {
                fullName: { type: 'string', example: 'Lara Mrad' },
                email: { type: 'string', example: 'lara.mrad@digitalhub.test' },
                role: { type: 'string', enum: roles, example: 'Trainer' },
                temporaryPassword: { type: 'string', example: 'Welcome2026!' },
              },
            },
          },
        },
      },
      responses: {
        201: { description: 'Created', ...memberResponse },
        ...errors,
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/staff/{id}': {
    get: {
      tags,
      summary: 'One staff account',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: { description: 'The account', ...memberResponse },
        ...errors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
    put: {
      tags,
      summary: 'Change the name or the role',
      description:
        "Nobody changes their own role. An admin can't change a director. A trainer still in a cohort keeps the Trainer role.",
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['fullName', 'role'],
              properties: {
                fullName: { type: 'string', example: 'Mohammad Dawi' },
                role: { type: 'string', enum: roles, example: 'Trainer' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Saved', ...memberResponse },
        ...errors,
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
      },
    },
  },
  '/staff/{id}/status': {
    patch: {
      tags,
      summary: 'Turn an account off or on',
      description:
        'Turning off signs the person out everywhere. Nothing is deleted, so their history stays.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['isActive'],
              properties: { isActive: { type: 'boolean', example: false } },
            },
          },
        },
      },
      responses: {
        200: { description: 'Saved', ...memberResponse },
        ...errors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
