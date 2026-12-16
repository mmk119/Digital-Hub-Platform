// Swagger docs for the cohorts module: copy this file for a new module, then add it in openapi.ts

export const trackSchemas = {
  Track: {
    type: 'object',
    properties: {
      trackId: { type: 'integer', example: 1 },
      trackName: { type: 'string', example: 'Full stack' },
    },
  },
}

export const trackPaths = {
  '/tracks': {
    get: {
      tags: ['Tracks'],
      summary: 'List the tracks',
      parameters: [{ $ref: '#/components/parameters/Search' }],
      responses: {
        200: {
          description: 'All tracks, or the ones that match the search',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: { type: 'array', items: { $ref: '#/components/schemas/Track' } },
                },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
  '/tracks/{id}': {
    get: {
      tags: ['Tracks'],
      summary: 'Get one track',
      parameters: [{ $ref: '#/components/parameters/Id' }],
      responses: {
        200: {
          description: 'The track',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { data: { $ref: '#/components/schemas/Track' } },
              },
            },
          },
        },
        400: { $ref: '#/components/responses/BadRequest' },
        401: { $ref: '#/components/responses/Unauthorized' },
        404: { $ref: '#/components/responses/NotFound' },
      },
    },
  },
}
