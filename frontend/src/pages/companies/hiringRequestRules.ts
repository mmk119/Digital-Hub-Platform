import { z } from 'zod'

export const MAX_DEVELOPERS = 2147483647
const base = {
  companyId: z
    .string()
    .regex(/^\d+$/, 'Choose a company.')
    .refine((id) => Number(id) > 0, 'Choose a company.'),
  roleTitle: z
    .string()
    .trim()
    .min(1, 'Enter the role title.')
    .max(150, 'Role title cannot be longer than 150 characters.'),
  developersNeeded: z
    .string()
    .refine(
      (value) => /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_DEVELOPERS,
      'Enter a whole number between 1 and 2147483647.',
    ),
  deadline: z.union([z.literal(''), z.iso.date()]),
}

export const hiringRequestForm = z.discriminatedUnion('jdSource', [
  z.object({
    ...base,
    jdSource: z.literal('file'),
    jd: z
      .custom<File | null>((value) => value === null || value instanceof File)
      .refine((file) => file !== null, 'Upload the JD as a PDF or paste its text.')
      .refine(
        (file) =>
          !file || file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'),
        'Upload a PDF file.',
      )
      .refine((file) => !file || file.size <= 5 * 1024 * 1024, 'The file is bigger than 5 MB.'),
    jdText: z.string().optional(),
  }),
  z.object({
    ...base,
    jdSource: z.literal('text'),
    jd: z.custom<File | null>().optional(),
    jdText: z
      .string()
      .trim()
      .min(50, 'Enter at least 50 characters for the job description.')
      .max(20000, 'Job description cannot be longer than 20,000 characters.'),
  }),
])

export type HiringRequestValues = z.input<typeof hiringRequestForm>
export type CheckedHiringRequest = z.output<typeof hiringRequestForm>
