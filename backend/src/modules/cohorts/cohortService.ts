// Cohorts module service: checks the input, decides the errors, and calls the repository.
// It never uses req or res.

import { readMinRate } from '../../db/attendanceRate'
import type { PoolClient } from 'pg'
import { parseId, parseInput } from '../../common/schemas'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import {
  cohortRepository,
  type Cohort,
  type CohortStaffMember,
  type CohortTrainee,
  type Track,
} from './cohortRepository'
import {
  assignStaffSchema,
  cohortBodySchema,
  listCohortsSchema,
  listTracksSchema,
} from './cohortSchema'

const COHORT_NOT_FOUND = 'Cohort not found.'

// A cohort's track must be Full stack or Mobile development, never a subject like English
async function checkCohortTrack(trackId: number, db?: PoolClient): Promise<void> {
  const track = await cohortRepository.findTrackById(trackId, db)

  if (!track) {
    throw new HttpError(404, 'Track not found.')
  }

  if (!track.isCohortTrack) {
    throw new HttpError(400, 'Validation failed.', [
      { field: 'trackId', message: 'Pick a cohort track: Full stack or Mobile development.' },
    ])
  }
}

export interface CohortDetail extends Cohort {
  staff: CohortStaffMember[]
  trainees: CohortTrainee[]
  // min_attendance_rate in Settings, for the attendance line and the red rates
  minRate: number
}

async function detail(cohortId: number): Promise<CohortDetail> {
  const cohort = await cohortRepository.findCohortById(cohortId)

  if (!cohort) {
    throw new HttpError(404, COHORT_NOT_FOUND)
  }

  const [staff, trainees, minRate] = await Promise.all([
    cohortRepository.findCohortStaff(cohortId),
    cohortRepository.findCohortTrainees(cohortId),
    readMinRate(),
  ])

  return { ...cohort, staff, trainees, minRate }
}

export const cohortService = {
  async listTracks(query: unknown): Promise<Track[]> {
    const filters = parseInput(listTracksSchema, query)
    return cohortRepository.findTracks(filters)
  },

  async getTrack(value: unknown): Promise<Track> {
    const id = parseId(value, 'Track id')
    const track = await cohortRepository.findTrackById(id)

    if (!track) {
      throw new HttpError(404, 'Track not found.')
    }

    return track
  },

  // A trainer only gets the cohorts they teach in
  async listCohorts(user: AuthUser, query: unknown): Promise<Cohort[]> {
    const filters = parseInput(listCohortsSchema, query)
    return cohortRepository.findCohorts(filters, user.role === 'Trainer' ? user.id : null)
  },

  // requireCohortStaff already kept trainers to their own cohorts
  async getCohort(id: unknown): Promise<CohortDetail> {
    return detail(parseId(id, 'Cohort id'))
  },

  // A new cohort can start empty: trainees join once they are accepted
  async createCohort(body: unknown): Promise<CohortDetail> {
    const input = parseInput(cohortBodySchema, body)
    await checkCohortTrack(input.trackId)
    const cohortId = await cohortRepository.createCohort(input)
    return detail(cohortId)
  },

  async updateCohort(id: unknown, body: unknown): Promise<CohortDetail> {
    const cohortId = parseId(id, 'Cohort id')
    const input = parseInput(cohortBodySchema, body)

    await withTransaction(async (client) => {
      const currentTrackId = await cohortRepository.lockCohortTrack(cohortId, client)

      if (currentTrackId === null) {
        throw new HttpError(404, COHORT_NOT_FOUND)
      }

      await checkCohortTrack(input.trackId, client)

      // Every trainee's track comes from their cohort, so it can't change under them
      if (
        input.trackId !== currentTrackId &&
        (await cohortRepository.hasEnrollments(cohortId, client))
      ) {
        throw new HttpError(409, "This cohort already has trainees, so its track can't change.")
      }

      await cohortRepository.updateCohort(cohortId, input, client)
    })

    return detail(cohortId)
  },

  async assignStaff(id: unknown, body: unknown): Promise<CohortDetail> {
    const cohortId = parseId(id, 'Cohort id')
    const input = parseInput(assignStaffSchema, body)

    await withTransaction(async (client) => {
      if (!(await cohortRepository.lockCohort(cohortId, client))) {
        throw new HttpError(404, COHORT_NOT_FOUND)
      }

      if (!(await cohortRepository.findTrackById(input.trackId, client))) {
        throw new HttpError(404, 'Track not found.')
      }

      // Only trainers teach: the director, admin and employment officer are never cohort staff
      const person = await cohortRepository.findStaffCandidate(input.userId, client)

      if (!person || person.role !== 'Trainer') {
        throw new HttpError(400, 'Only a trainer can be assigned to a cohort.')
      }

      if (!person.isActive) {
        throw new HttpError(400, "This trainer's account is turned off.")
      }

      if (
        input.position === 'Lead' &&
        (await cohortRepository.hasLead(cohortId, input.trackId, client))
      ) {
        throw new HttpError(409, 'This track already has a lead trainer in this cohort.')
      }

      await cohortRepository.assignStaff(cohortId, input, client)
    })

    return detail(cohortId)
  },

  async removeStaff(id: unknown, staffId: unknown): Promise<CohortDetail> {
    const cohortId = parseId(id, 'Cohort id')
    const cohortStaffId = parseId(staffId, 'Cohort staff id')

    if (!(await cohortRepository.removeStaff(cohortId, cohortStaffId))) {
      throw new HttpError(404, "This person is not on this cohort's staff.")
    }

    return detail(cohortId)
  },
}
