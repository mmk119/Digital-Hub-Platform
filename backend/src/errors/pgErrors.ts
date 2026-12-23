import { DatabaseError } from 'pg'
import { HttpError } from './HttpError'

// UNIQUE constraints and unique indexes: the message the user sees (409)
const uniqueMessages: Record<string, string> = {
  users_email_key: 'This email is already used.',
  cohorts_cohortnumber_key: 'A cohort with this number already exists.',
  tracks_trackname_key: 'A track with this name already exists.',
  cohortstaff_cohortid_trackid_userid_key:
    'This person is already assigned to this cohort and track.',
  enrollments_traineeid_cohortid_key: 'This trainee is already in this cohort.',
  one_active_enrollment: 'This trainee is already in an active cohort.',
  attendancedays_cohortid_attendancedate_key: 'Attendance for this day is already taken.',
  companies_companyname_key: 'A company with this name already exists.',
  companies_name_lower_key: 'A company with this name already exists.',
  matches_hiringrequestid_traineeid_key: 'This trainee is already on the list.',
  placements_matchid_key: 'This match already has a placement.',
  teams_assignmentid_teamname_key: 'A team with this name already exists for this project.',
}

// CHECK constraints: the message the user sees (400)
const checkMessages: Record<string, string> = {
  chk_cohort_number: 'The cohort number must be above 0.',
  chk_cohort_dates: 'The end date must be after the start date.',
  chk_enrollment_dates: 'The leaving date must be on or after the joining date.',
  chk_arrival_time: 'Late needs an arrival time, and the other statuses must not have one.',
  chk_absence_dates: 'The end date must be on or after the start date.',
  chk_absence_review: 'A reviewed request needs the reviewer and the review time.',
  chk_developers_needed: 'The number of developers needed must be at least 1.',
  chk_jd_given: 'Upload the JD as a PDF or paste its text.',
  chk_ai_score: 'The AI score must be between 0 and 100.',
  chk_ai_fields: 'Only AI suggestions have a score and a reason.',
  chk_match_sent: 'A sent match needs the time it was sent.',
  chk_match_answer: "An answered match needs the answer time, and others can't have one.",
  chk_placement_dates: 'The end date must be on or after the start date.',
  chk_session_times: 'The end time must be after the start time.',
  chk_session_teacher: 'Pick a trainer or a guest speaker, not both.',
}

// Foreign keys: which record was missing when the id doesn't exist (404)
const foreignKeyEntities: Record<string, string> = {
  enrollments_cohortid_fkey: 'Cohort',
  enrollments_traineeid_fkey: 'Trainee',
  cohorts_trackid_fkey: 'Track',
  cohortstaff_cohortid_fkey: 'Cohort',
  cohortstaff_trackid_fkey: 'Track',
  cohortstaff_userid_fkey: 'Staff member',
  attendancedays_cohortid_fkey: 'Cohort',
  attendancerecords_traineeid_fkey: 'Trainee',
  absencerequests_traineeid_fkey: 'Trainee',
  hiringrequests_companyid_fkey: 'Company',
  matches_hiringrequestid_fkey: 'Hiring request',
  matches_traineeid_fkey: 'Trainee',
  placements_matchid_fkey: 'Match',
}

function lookup(messages: Record<string, string>, constraint: string): string | undefined {
  return Object.hasOwn(messages, constraint) ? messages[constraint] : undefined
}

function handleForeignKey(error: DatabaseError): HttpError {
  // Deleting a row that other rows still use (ON DELETE RESTRICT)
  if (error.detail?.includes('is still referenced')) {
    return new HttpError(409, 'This record is used by other records.')
  }

  const entity = lookup(foreignKeyEntities, error.constraint ?? '')
  return new HttpError(404, entity ? `${entity} not found.` : 'Related record not found.')
}

// Turns a PostgreSQL error into an HTTP error, or null when it isn't one we know
export function fromDatabaseError(error: unknown): HttpError | null {
  if (!(error instanceof DatabaseError)) {
    return null
  }

  const constraint = error.constraint ?? ''

  switch (error.code) {
    case '23505':
      return new HttpError(409, lookup(uniqueMessages, constraint) ?? 'This record already exists.')
    case '23503':
      return handleForeignKey(error)
    case '23514':
      return new HttpError(400, lookup(checkMessages, constraint) ?? 'Invalid value.')
    case '23502':
      return new HttpError(400, 'A required field is missing.')
    case '22P02':
    case '22007':
    case '22008':
      return new HttpError(400, 'Invalid data format.')
    case '22001':
      return new HttpError(400, 'A value is too long.')
    case '22003':
      return new HttpError(400, 'A number is out of range.')
    default:
      return null
  }
}
