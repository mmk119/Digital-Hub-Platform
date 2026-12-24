// Staff module service: the rules for staff accounts. It never uses req or res.
// Accounts are turned off, never deleted, so attendance and matches keep their history.

import { parseId, parseInput } from '../../common/schemas'
import { writeAudit } from '../../db/audit'
import { withTransaction } from '../../db/transaction'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { hashPassword } from '../../utils/password'
import { staffRepository, type StaffMember } from './staffRepository'
import {
  createStaffSchema,
  listStaffSchema,
  staffStatusSchema,
  updateStaffSchema,
  type StaffRole,
} from './staffSchema'

const NOT_FOUND = 'Staff member not found.'

// An admin manages everyone except directors, and can't make anyone a director
function checkDirectorRule(user: AuthUser, ...roles: StaffRole[]): void {
  if (user.role === 'Admin' && roles.includes('Director')) {
    throw new HttpError(403, "An admin can't create or change a director.")
  }
}

async function findOrFail(userId: number): Promise<StaffMember> {
  const member = await staffRepository.findById(userId)

  if (!member) {
    throw new HttpError(404, NOT_FOUND)
  }

  return member
}

export const staffService = {
  async list(query: unknown): Promise<StaffMember[]> {
    return staffRepository.list(parseInput(listStaffSchema, query))
  },

  async get(id: unknown): Promise<StaffMember> {
    return findOrFail(parseId(id))
  },

  async create(user: AuthUser, body: unknown): Promise<StaffMember> {
    const input = parseInput(createStaffSchema, body)
    checkDirectorRule(user, input.role)

    // A duplicate email fails on the UNIQUE index: 409 "This email is already used."
    const passwordHash = await hashPassword(input.temporaryPassword)
    const userId = await withTransaction(async (client) => {
      const id = await staffRepository.create({ ...input, passwordHash }, client)
      await writeAudit(
        {
          userId: user.id,
          action: 'staff.create',
          entity: 'Users',
          entityId: id,
          details: { role: input.role },
        },
        client,
      )
      return id
    })

    return findOrFail(userId)
  },

  async update(user: AuthUser, id: unknown, body: unknown): Promise<StaffMember> {
    const userId = parseId(id)
    const input = parseInput(updateStaffSchema, body)

    await withTransaction(async (client) => {
      const current = await staffRepository.lockById(userId, client)

      if (!current) {
        throw new HttpError(404, NOT_FOUND)
      }

      checkDirectorRule(user, current.role, input.role)

      if (input.role !== current.role) {
        // Nobody can lock themselves out by changing their own role
        if (userId === user.id) {
          throw new HttpError(400, "You can't change your own role.")
        }

        // A trainer still teaching in a cohort keeps the Trainer role
        if (current.role === 'Trainer' && (await staffRepository.isInAnyCohort(userId, client))) {
          throw new HttpError(
            409,
            'Remove this trainer from their cohorts before changing the role.',
          )
        }
      }

      await staffRepository.update(userId, input, client)
      await writeAudit(
        {
          userId: user.id,
          action: 'staff.update',
          entity: 'Users',
          entityId: userId,
          details: { previousRole: current.role, role: input.role },
        },
        client,
      )
    })

    return findOrFail(userId)
  },

  async setStatus(user: AuthUser, id: unknown, body: unknown): Promise<StaffMember> {
    const userId = parseId(id)
    const { isActive } = parseInput(staffStatusSchema, body)

    if (userId === user.id && !isActive) {
      throw new HttpError(400, "You can't turn off your own account.")
    }

    await withTransaction(async (client) => {
      const current = await staffRepository.lockById(userId, client)

      if (!current) {
        throw new HttpError(404, NOT_FOUND)
      }

      checkDirectorRule(user, current.role)
      await staffRepository.setActive(userId, isActive, client)

      // Turned off: no new sign in tokens from now on, so they are out within 15 minutes at most
      if (!isActive) {
        await staffRepository.revokeRefreshTokens(userId, client)
      }
      await writeAudit(
        {
          userId: user.id,
          action: 'staff.status',
          entity: 'Users',
          entityId: userId,
          details: { isActive },
        },
        client,
      )
    })

    return findOrFail(userId)
  },
}
