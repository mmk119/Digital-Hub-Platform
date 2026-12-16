// The pieces every module reuses in its docs: how calls are signed in, the error shape,
// the pagination shape and the common error responses. A module points to them with $ref.

export const securitySchemes = {
  // Until SCRUM-24 replaces it, a call says which seed user it is with this header
  devUser: {
    type: 'apiKey',
    in: 'header',
    name: 'X-Dev-User-Id',
    description: 'Development only: a seed UserID, ex: 1 for the director, 10 for a trainee.',
  },
}

export const sharedSchemas = {
  Error: {
    type: 'object',
    properties: {
      error: { type: 'string', example: 'Validation failed.' },
      details: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            field: { type: 'string', example: 'companyName' },
            message: {
              type: 'string',
              example: 'Too small: expected string to have >=2 characters',
            },
          },
        },
      },
    },
  },
  Pagination: {
    type: 'object',
    properties: {
      total: { type: 'integer', example: 42 },
      page: { type: 'integer', example: 1 },
      limit: { type: 'integer', example: 10 },
      totalPages: { type: 'integer', example: 5 },
    },
  },
}

export const sharedParameters = {
  Id: { name: 'id', in: 'path', required: true, schema: { type: 'integer', minimum: 1 } },
  Page: { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
  Limit: {
    name: 'limit',
    in: 'query',
    schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 },
  },
  Search: { name: 'search', in: 'query', schema: { type: 'string', maxLength: 100 } },
}

// A small helper so each error response is one line below
function errorResponse(description: string): object {
  return {
    description,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  }
}

export const sharedResponses = {
  BadRequest: errorResponse(
    'The request is wrong (bad JSON, missing or invalid fields, unknown fields).',
  ),
  Unauthorized: errorResponse('Not signed in.'),
  Forbidden: errorResponse("Signed in, but this role can't do this."),
  NotFound: errorResponse('Not found.'),
  Conflict: errorResponse(
    'The request is fine, but the data says no (duplicate, already taken, in use).',
  ),
  TooLarge: errorResponse('The file or the body is too big.'),
}
