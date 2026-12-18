// Swagger docs for the auth module. After POST /auth/login here, the browser keeps the cookies,
// so every "Try it out" below is signed in as that person.

const noAuth: never[] = []

// An error answer with its own description, in the shared { error, details } shape
function errorResponse(description: string): object {
  return {
    description,
    content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  }
}

const tooManyTries = errorResponse('Too many tries from this address, wait 15 minutes.')

export const authSecuritySchemes = {
  cookieAuth: {
    type: 'apiKey',
    in: 'cookie',
    name: 'accessToken',
    description: 'Set by POST /auth/login. Lasts 15 minutes, POST /auth/refresh gives a new one.',
  },
}

export const authSchemas = {
  SignedInUser: {
    type: 'object',
    properties: {
      userId: { type: 'integer', example: 3 },
      fullName: { type: 'string', example: 'Rim Al Mahmoud' },
      email: { type: 'string', example: 'rim.almahmoud@digitalhub.test' },
      role: {
        type: 'string',
        enum: ['Director', 'Admin', 'Trainer', 'EmploymentOfficer', 'Trainee'],
        example: 'Trainer',
      },
      isLead: { type: 'boolean', example: true },
    },
  },
}

const userResponse = {
  content: {
    'application/json': {
      schema: {
        type: 'object',
        properties: { data: { $ref: '#/components/schemas/SignedInUser' } },
      },
    },
  },
}

export const authPaths = {
  '/auth/login': {
    post: {
      tags: ['Auth'],
      summary: 'Sign in with email and password',
      description:
        'Sets the accessToken (15 minutes) and refreshToken (7 days) httpOnly cookies. ' +
        'Every seed account has the password Password123!',
      security: noAuth,
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: {
              type: 'object',
              required: ['email', 'password'],
              properties: {
                email: { type: 'string', example: 'joseph.atallah@digitalhub.test' },
                password: { type: 'string', example: 'Password123!' },
              },
            },
          },
        },
      },
      responses: {
        200: { description: 'Signed in, the cookies are set', ...userResponse },
        400: { $ref: '#/components/responses/BadRequest' },
        401: errorResponse('Email or password is wrong (never says which one).'),
        403: errorResponse('This account is turned off.'),
        429: tooManyTries,
      },
    },
  },
  '/auth/refresh': {
    post: {
      tags: ['Auth'],
      summary: 'Get a new pair of cookies',
      description:
        'Reads the refreshToken cookie, revokes it and sets a new pair. A used token never works again.',
      security: noAuth,
      responses: {
        200: { description: 'New cookies are set', ...userResponse },
        401: errorResponse('No refresh cookie, or it was used, expired or revoked.'),
        429: tooManyTries,
      },
    },
  },
  '/auth/logout': {
    post: {
      tags: ['Auth'],
      summary: 'Sign out',
      description: 'Revokes the refresh token and clears both cookies.',
      security: noAuth,
      responses: { 204: { description: 'Signed out' } },
    },
  },
  '/auth/me': {
    get: {
      tags: ['Auth'],
      summary: 'Who is signed in',
      responses: {
        200: { description: 'The signed in user', ...userResponse },
        401: { $ref: '#/components/responses/Unauthorized' },
      },
    },
  },
}
