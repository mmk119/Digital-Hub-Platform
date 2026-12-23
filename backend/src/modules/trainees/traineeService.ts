import { parseId, parseInput } from '../../common/schemas'
import { writeAudit } from '../../db/audit'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { hashPassword } from '../../utils/password'
import { traineeRepository } from './traineeRepository'
import { createTraineeSchema, listTraineesSchema, updateEnrollmentSchema } from './traineeSchema'

function requireWriter(user: AuthUser): void {
  if (user.role !== 'Director' && user.role !== 'Admin') {
    throw new HttpError(403, "You don't have access to this.")
  }
}

function trainerScope(user: AuthUser): number | null {
  if (user.role === 'Trainer') return user.id
  requireWriter(user)
  return null
}

export const traineeService = {
  async listTrainees(query: unknown, user: AuthUser) {
    const trainerId = trainerScope(user)
    const filters = parseInput(listTraineesSchema, query)
    const [trainees, minRate] = await Promise.all([
      traineeRepository.findTrainees(filters, trainerId),
      traineeRepository.findMinRate(),
    ])
    return { trainees, minRate }
  },

  async getTrainee(value: unknown, user: AuthUser) {
    const trainerId = trainerScope(user)
    const id = parseId(value, 'Trainee id')
    const trainee = await traineeRepository.findTraineeById(id, trainerId)
    if (!trainee) throw new HttpError(404, 'Trainee not found.')

    const enrollmentHistory = await traineeRepository.findEnrollmentHistory(id, trainerId)
    const current = enrollmentHistory.find(
      (row) => row.status === 'Enrolled' || row.status === 'InTraining',
    )
    const latest = current ?? enrollmentHistory[0]
    // The summary at the top of the profile reads the current enrollment, or the last one
    return {
      ...trainee,
      enrollmentHistory,
      attendanceRate: latest?.attendanceRate ?? null,
      absenceRate: latest?.absenceRate ?? null,
      belowMinimum: latest?.belowMinimum ?? false,
      minRate: await traineeRepository.findMinRate(),
    }
  },

  async createTrainee(body: unknown, user: AuthUser) {
    requireWriter(user)
    const input = parseInput(createTraineeSchema, body)
    const { fullName, email, temporaryPassword, cohortId, joinedAt } = input

    // Hash before opening the transaction to keep the connection free.
    const passwordHash = await hashPassword(temporaryPassword)
    return withTransaction(async (client) => {
      const cohort = await traineeRepository.findCohortForEnrollment(client, cohortId)
      if (!cohort) throw new HttpError(404, 'Cohort not found.')
      if (cohort.status === 'Closed') {
        throw new HttpError(400, 'This cohort is closed. Choose an upcoming or running cohort.')
      }
      if (joinedAt < cohort.startDate || joinedAt > cohort.endDate) {
        throw new HttpError(400, 'The joining date must be between the cohort start and end dates.')
      }

      const existing = await traineeRepository.findUserByEmail(client, email)
      let userId: number

      if (existing) {
        if (existing.role !== 'Trainee' || !existing.isActive) {
          throw new HttpError(409, 'This email is already used.')
        }
        userId = existing.userId
        const activeId = await traineeRepository.findActiveEnrollment(client, userId)
        if (activeId !== null) {
          throw new HttpError(409, 'This trainee is already in an active cohort.')
        }
        if (!(await traineeRepository.hasDroppedEnrollment(client, userId))) {
          throw new HttpError(409, 'This email is already used.')
        }
        if (await traineeRepository.hasEnrollmentInCohort(client, userId, cohortId)) {
          throw new HttpError(409, 'This trainee was already in this cohort.')
        }
        // Keep the original account, password, profile and enrollment history.
      } else {
        userId = await traineeRepository.createUser(client, fullName, email, passwordHash)
        await traineeRepository.createProfile(client, userId)
      }

      await traineeRepository.createEnrollment(client, userId, cohortId, joinedAt)
      await writeAudit(
        {
          userId: user.id,
          action: 'trainee.create',
          entity: 'Users',
          entityId: userId,
          details: { cohortId, joinedAt, rejoined: Boolean(existing) },
        },
        client,
      )
      // A returning trainee keeps their old name and password, so the page says so
      return {
        userId,
        fullName: existing?.fullName ?? fullName,
        cohortId,
        status: 'Enrolled' as const,
        rejoined: Boolean(existing),
      }
    })
  },

  async updateEnrollment(value: unknown, body: unknown, user: AuthUser) {
    requireWriter(user)
    const traineeId = parseId(value, 'Trainee id')
    const { status } = parseInput(updateEnrollmentSchema, body)
    return withTransaction(async (client) => {
      const enrollmentId = await traineeRepository.updateEnrollment(client, traineeId, status)
      if (enrollmentId === null) throw new HttpError(404, 'Active enrollment not found.')
      await writeAudit(
        {
          userId: user.id,
          action: 'trainee.enrollment',
          entity: 'Enrollments',
          entityId: enrollmentId,
          details: { traineeId, status },
        },
        client,
      )
      return { traineeId, enrollmentId, status }
    })
  },
}
