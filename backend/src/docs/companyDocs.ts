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

const hiringStatus = {
  type: 'string',
  enum: ['Open', 'Matching', 'Sent', 'Closed', 'Cancelled'],
  example: 'Open',
}

const hiringRequestBodyProperties = {
  companyId: {
    type: 'integer',
    minimum: 1,
    maximum: 2147483647,
    example: 3,
  },
  roleTitle: {
    type: 'string',
    minLength: 1,
    maxLength: 150,
    example: 'Frontend Developer',
  },
  developersNeeded: {
    type: 'integer',
    minimum: 1,
    maximum: 2147483647,
    example: 2,
  },
  deadline: {
    type: 'string',
    format: 'date',
    example: '2026-12-30',
  },
}

const pdf = { type: 'string', format: 'binary' }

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

  HiringStatus: hiringStatus,

  HiringRequestBody: {
    type: 'object',
    additionalProperties: false,
    required: ['companyId', 'roleTitle', 'developersNeeded'],
    oneOf: [{ required: ['jd'] }, { required: ['jdText'] }],
    properties: {
      ...hiringRequestBodyProperties,
      jd: {
        ...pdf,
        description: 'Job description PDF. Maximum file size: 5 MB.',
      },
      jdText: {
        type: 'string',
        minLength: 50,
        maxLength: 20000,
        description: 'Pasted job description, instead of a PDF.',
      },
    },
  },

  HiringRequestListItem: {
    type: 'object',
    properties: {
      hiringRequestId: { type: 'integer', example: 1 },
      companyId: hiringRequestBodyProperties.companyId,
      companyName: { type: 'string', example: 'Phoenician Pay' },
      roleTitle: hiringRequestBodyProperties.roleTitle,
      developersNeeded: hiringRequestBodyProperties.developersNeeded,
      deadline: {
        ...hiringRequestBodyProperties.deadline,
        nullable: true,
      },
      status: { $ref: '#/components/schemas/HiringStatus' },
      createdBy: { type: 'integer', example: 9 },
      createdAt: { type: 'string', example: '2026-12-20 09:00:00' },
      sentCount: {
        type: 'integer',
        minimum: 0,
        example: 3,
        description: 'Number of matches with status Sent, Accepted or NotAccepted.',
      },
      acceptedCount: {
        type: 'integer',
        minimum: 0,
        example: 2,
        description: 'Number of accepted matches.',
      },
    },
  },

  HiringRequestDetail: {
    allOf: [
      { $ref: '#/components/schemas/HiringRequestListItem' },
      {
        type: 'object',
        properties: {
          jdUrl: {
            type: 'string',
            nullable: true,
            example: '/api/hiring-requests/1/jd',
            description: 'Authenticated PDF endpoint, or null for pasted text.',
          },
          jdText: {
            type: 'string',
            nullable: true,
            description: 'Pasted job description, or null for a PDF request.',
          },
          warning: {
            type: 'string',
            nullable: true,
            example: null,
            description: 'A warning when no readable text could be extracted from the PDF.',
          },
        },
      },
    ],
  },

  HiringRequestStatusBody: {
    type: 'object',
    additionalProperties: false,
    required: ['status'],
    properties: {
      status: {
        type: 'string',
        enum: ['Cancelled', 'Closed'],
        example: 'Cancelled',
      },
    },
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

const hiringRequestBody = {
  required: true,
  content: {
    'multipart/form-data': {
      schema: { $ref: '#/components/schemas/HiringRequestBody' },
    },
  },
}

const hiringRequestStatusBody = {
  required: true,
  content: {
    'application/json': {
      schema: { $ref: '#/components/schemas/HiringRequestStatusBody' },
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

const hiringRequestErrors = {
  ...commonErrors,
  404: { $ref: '#/components/responses/NotFound' },
}

const hiringRequestReadAccess =
  'Available to Director, Employment Officer and lead trainers in cohorts that are not closed.'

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

  '/hiring-requests': {
    get: {
      tags: ['Companies'],
      summary: 'List hiring requests',
      description:
        'Returns hiring requests with company names and sent and accepted trainee counts. ' +
        hiringRequestReadAccess,
      parameters: [
        {
          name: 'status',
          in: 'query',
          schema: { $ref: '#/components/schemas/HiringStatus' },
          description: 'Filter requests by status.',
        },
        {
          name: 'companyId',
          in: 'query',
          schema: {
            type: 'integer',
            minimum: 1,
            maximum: 2147483647,
          },
          description: 'Filter requests by company.',
        },
      ],
      responses: {
        200: dataResponse('Hiring requests', {
          type: 'array',
          items: { $ref: '#/components/schemas/HiringRequestListItem' },
        }),
        ...commonErrors,
      },
    },

    post: {
      tags: ['Companies'],
      summary: 'Create a hiring request',
      description:
        'Creates an Open hiring request with exactly one JD PDF up to 5 MB or pasted text. ' +
        'The extracted text is saved for AI matching. An unreadable PDF is saved with a warning. ' +
        'Omit the deadline if it is not needed. Available to Director and Employment Officer.',
      requestBody: hiringRequestBody,
      responses: {
        201: dataResponse('Hiring request created', {
          $ref: '#/components/schemas/HiringRequestDetail',
        }),
        ...hiringRequestErrors,
        413: { $ref: '#/components/responses/TooLarge' },
      },
    },
  },

  '/hiring-requests/{id}': {
    get: {
      tags: ['Companies'],
      summary: 'Get hiring request details',
      description:
        'Returns request information, trainee counts, the PDF URL or pasted text, and any PDF extraction warning. ' +
        hiringRequestReadAccess,
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: dataResponse('Hiring request details', {
          $ref: '#/components/schemas/HiringRequestDetail',
        }),
        ...hiringRequestErrors,
      },
    },
  },

  '/hiring-requests/{id}/status': {
    patch: {
      tags: ['Companies'],
      summary: 'Cancel or close a hiring request',
      description:
        'Cancellation is allowed from Open or Matching. Closing is allowed from Sent only when no trainee is still Sent. ' +
        'Other transitions return 409. Available to Director and Employment Officer.',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      requestBody: hiringRequestStatusBody,
      responses: {
        200: dataResponse('Hiring request status updated', {
          $ref: '#/components/schemas/HiringRequestDetail',
        }),
        ...hiringRequestErrors,
        409: { $ref: '#/components/responses/Conflict' },
        413: { $ref: '#/components/responses/TooLarge' },
      },
    },
  },

  '/hiring-requests/{id}/jd': {
    get: {
      tags: ['Companies'],
      summary: 'Read a private JD PDF',
      description:
        'Returns the stored job description as a PDF; pasted JDs return 404. ' +
        hiringRequestReadAccess,
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: {
          description: 'Job description PDF',
          content: {
            'application/pdf': {
              schema: pdf,
            },
          },
        },
        ...hiringRequestErrors,
      },
    },
  },
}
