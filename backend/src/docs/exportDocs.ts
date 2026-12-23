// Swagger docs for the exports module (SCRUM-38): the register and the placement overview as
// Excel files, with the same filters and the same access as their pages.

const tags = ['Exports']

const errors = {
  400: { $ref: '#/components/responses/BadRequest' },
  401: { $ref: '#/components/responses/Unauthorized' },
  403: { $ref: '#/components/responses/Forbidden' },
  404: { $ref: '#/components/responses/NotFound' },
}

// An .xlsx download, named by the Content-Disposition header
function excelFile(description: string, example: string) {
  return {
    description,
    headers: {
      'Content-Disposition': {
        description: 'attachment, with the file name',
        schema: { type: 'string', example: `attachment; filename="${example}"` },
      },
    },
    content: {
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
        schema: { type: 'string', format: 'binary' },
      },
    },
  }
}

export const exportPaths = {
  '/cohorts/{id}/register/export': {
    get: {
      tags,
      summary: "A cohort's monthly register as an Excel file (director, admin, cohort staff)",
      description:
        'The same rows as GET /cohorts/{id}/register: one row per trainee, one column per ' +
        'recorded day (remote days say Remote), the attendance rate and whether it is below the ' +
        'minimum from Settings (80% by default), worked out like the page: excused days are left out. A month with no attendance gives a file that says so. ' +
        'A trainer who does not teach the cohort gets 404, like the page.',
      parameters: [
        { $ref: '#/components/parameters/Id' },
        {
          name: 'month',
          in: 'query',
          required: true,
          schema: {
            type: 'string',
            example: '2026-12',
            pattern: '^(?!0000)[0-9]{4}-(0[1-9]|1[0-2])$',
          },
        },
      ],
      responses: {
        200: excelFile('One sheet, Attendance', 'Cohort-4-attendance-2026-12.xlsx'),
        ...errors,
      },
    },
  },
  '/placements/overview/export': {
    get: {
      tags,
      summary: 'The placement overview as an Excel file (director and employment officer)',
      description:
        'The same rows and filters as GET /placements/overview, in three sheets: Not matched ' +
        '(status), Matched (company, role, sent on) and Working (company, role, start date, end ' +
        'date, outcome). Each sheet says which filters it used. An unknown cohort or track gives ' +
        'empty sheets, like the page.',
      parameters: [
        {
          name: 'cohortId',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1 },
          example: 4,
        },
        {
          name: 'trackId',
          in: 'query',
          required: false,
          schema: { type: 'integer', minimum: 1 },
          example: 1,
        },
      ],
      responses: {
        200: excelFile(
          'Three sheets: Not matched, Matched and Working',
          'Placements-Cohort-4-Full-stack-2026-12-23.xlsx',
        ),
        400: errors[400],
        401: errors[401],
        403: errors[403],
      },
    },
  },
}
