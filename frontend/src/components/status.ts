// The words and colors for every status in our database ENUMs, used by <StatusPill>.

export type Tone = 'green' | 'amber' | 'blue' | 'red' | 'grey' | 'cyan'

// Every status value in our ENUMs, with its color and the words people see
export const STATUSES: Record<string, { tone: Tone; label: string }> = {
  // attendance_status
  Present: { tone: 'green', label: 'Present' },
  Late: { tone: 'amber', label: 'Late' },
  Absent: { tone: 'red', label: 'Absent' },
  Excused: { tone: 'grey', label: 'Excused' },
  // attendance_mode
  Onsite: { tone: 'blue', label: 'Onsite' },
  Remote: { tone: 'cyan', label: 'Remote' },
  // request_status
  Pending: { tone: 'amber', label: 'Pending' },
  Approved: { tone: 'green', label: 'Approved' },
  Rejected: { tone: 'red', label: 'Rejected' },
  // cohort_status
  Upcoming: { tone: 'blue', label: 'Upcoming' },
  InTraining: { tone: 'green', label: 'In training' },
  Closed: { tone: 'grey', label: 'Closed' },
  // enrollment_status
  Enrolled: { tone: 'blue', label: 'Enrolled' },
  Graduated: { tone: 'green', label: 'Graduated' },
  Dropped: { tone: 'grey', label: 'Dropped' },
  // hiring_status
  Open: { tone: 'blue', label: 'Open' },
  Matching: { tone: 'amber', label: 'Matching' },
  Sent: { tone: 'cyan', label: 'Sent' },
  Cancelled: { tone: 'grey', label: 'Cancelled' },
  // match_status and match_source
  Suggested: { tone: 'blue', label: 'Suggested' },
  Removed: { tone: 'grey', label: 'Removed' },
  Accepted: { tone: 'green', label: 'Accepted' },
  NotAccepted: { tone: 'red', label: 'Not accepted' },
  AI: { tone: 'cyan', label: 'AI' },
  Lead: { tone: 'blue', label: 'Added by lead' },
  // A trainee's matching status (worked out by GET /api/trainees, not an ENUM)
  NeverSent: { tone: 'grey', label: 'Never sent' },
  OnList: { tone: 'blue', label: 'On a list' },
  Waiting: { tone: 'amber', label: 'Waiting for an answer' },
  Working: { tone: 'green', label: 'Working' },
  // placement_outcome
  InInternship: { tone: 'blue', label: 'In internship' },
  Kept: { tone: 'green', label: 'Kept' },
  NotKept: { tone: 'red', label: 'Not kept' },
  Left: { tone: 'grey', label: 'Left' },
}

export function statusLabel(status: string): string {
  return STATUSES[status]?.label ?? status
}
