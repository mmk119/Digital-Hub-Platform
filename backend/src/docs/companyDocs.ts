const companyBodyProperties = {
  companyName: { type: 'string', minLength: 1, maxLength: 150, example: 'Tech Solutions' },
  description: { type: 'string', example: 'Software development company' },
  field: { type: 'string', maxLength: 100, example: 'Technology' },
  location: { type: 'string', maxLength: 100, example: 'Beirut' },
  contactName: { type: 'string', minLength: 1, maxLength: 100, example: 'Ahmad Ali' },
  contactRole: { type: 'string', maxLength: 100, example: 'HR Manager' },
  contactPhone: {
    type: 'string',
    minLength: 6,
    maxLength: 30,
    pattern: '^\\+?[0-9 ]+$',
    example: '+961 70 123456',
  },
  contactEmail: {
    type: 'string',
    format: 'email',
    maxLength: 150,
    example: 'hr@example.com',
  },
}

const placementCounts = {
  placedCount: { type: 'integer', minimum: 0, example: 3 },
  keptCount: { type: 'integer', minimum: 0, example: 2 },
}

export const companySchemas = {
  CompanyBody: {
    type: 'object',
    additionalProperties: false,
    required: ['companyName', 'contactName', 'contactEmail'],
    properties: companyBodyProperties,
  },

  Company: {
    type: 'object',
    properties: {
      companyId: { type: 'integer', example: 1 },
      ...companyBodyProperties,
      description: { ...companyBodyProperties.description, nullable: true },
      field: { ...companyBodyProperties.field, nullable: true },
      location: { ...companyBodyProperties.location, nullable: true },
      contactRole: { ...companyBodyProperties.contactRole, nullable: true },
      contactPhone: { ...companyBodyProperties.contactPhone, nullable: true },
      contactEmail: companyBodyProperties.contactEmail,
      createdBy: { type: 'integer', example: 9 },
      createdAt: { type: 'string', example: '2026-12-16 09:00:00' },
    },
  },

  CompanyListItem: {
    allOf: [
      { $ref: '#/components/schemas/Company' },
      {
        type: 'object',
        properties: placementCounts,
      },
    ],
  },

  CompanyHiringRequest: {
    type: 'object',
    properties: {
      hiringRequestId: { type: 'integer', example: 1 },
      roleTitle: { type: 'string', example: 'Frontend Developer' },
      developersNeeded: { type: 'integer', minimum: 1, example: 3 },
      deadline: { type: 'string', format: 'date', nullable: true, example: '2026-12-30' },
      status: {
        type: 'string',
        enum: ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled'],
        example: 'Open',
      },
      createdAt: { type: 'string', example: '2026-12-16 09:00:00' },
    },
  },

  CompanyPlacement: {
    type: 'object',
    properties: {
      placementId: { type: 'integer', example: 1 },
      traineeId: { type: 'integer', example: 12 },
      traineeName: { type: 'string', example: 'Ahmad Ali' },
      hiringRequestId: { type: 'integer', example: 1 },
      roleTitle: { type: 'string', example: 'Frontend Developer' },
      startDate: { type: 'string', format: 'date', example: '2026-12-01' },
      endDate: { type: 'string', format: 'date', nullable: true },
      outcome: {
        type: 'string',
        enum: ['InInternship', 'Kept', 'NotKept', 'Left'],
        example: 'InInternship',
      },
    },
  },

  CompanyProfile: {
    allOf: [
      { $ref: '#/components/schemas/CompanyListItem' },
      {
        type: 'object',
        properties: {
          hiringRequests: {
            type: 'array',
            items: { $ref: '#/components/schemas/CompanyHiringRequest' },
          },
          placements: {
            type: 'array',
            items: { $ref: '#/components/schemas/CompanyPlacement' },
          },
        },
      },
    ],
  },
}

const companyRequestBody = {
  required: true,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/CompanyBody' },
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

export const companyPaths = {
  '/companies': {
    get: {
      tags: ['Companies'],
      summary: 'List companies',
      description: 'Available to Director, Admin and Employment Officer.',
      parameters: [
        { $ref: '#/components/parameters/Search' },
        {
          name: 'field',
          in: 'query',
          schema: { type: 'string', minLength: 1, maxLength: 100 },
          description: 'Filter companies by field.',
        },
      ],
      responses: {
        200: dataResponse('Companies with placement counts', {
          type: 'array',
          items: { $ref: '#/components/schemas/CompanyListItem' },
        }),
        ...commonErrors,
      },
    },

    post: {
      tags: ['Companies'],
      summary: 'Create a company',
      description: 'Available to Director and Employment Officer.',
      requestBody: companyRequestBody,
      responses: {
        201: dataResponse('Company created', {
          $ref: '#/components/schemas/Company',
        }),
        ...commonErrors,
        409: { $ref: '#/components/responses/Conflict' },
        413: { $ref: '#/components/responses/TooLarge' },
      },
    },
  },

  '/companies/{id}': {
    get: {
      tags: ['Companies'],
      summary: 'Get company profile',
      description:
        'Returns company details, placement counts, hiring requests and placement history. Available to Director, Admin and Employment Officer.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: dataResponse('Company profile', {
          $ref: '#/components/schemas/CompanyProfile',
        }),
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
      },
    },

    put: {
      tags: ['Companies'],
      summary: 'Update a company',
      description:
        'Replaces editable company information. Omitted optional fields become null. Available to Director and Employment Officer.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: companyRequestBody,
      responses: {
        200: dataResponse('Company updated', {
          $ref: '#/components/schemas/Company',
        }),
        ...commonErrors,
        404: { $ref: '#/components/responses/NotFound' },
        409: { $ref: '#/components/responses/Conflict' },
        413: { $ref: '#/components/responses/TooLarge' },
      },
    },
  },
}
