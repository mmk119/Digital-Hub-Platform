import { parseId, parseInput } from '../../common/schemas'
import { HttpError } from '../../errors/HttpError'
import type { AuthUser } from '../../middleware/auth'
import { readStipend } from './stipendRepository'
import { calculateStipend, type StipendResponse } from './stipendRules'
import { stipendQuerySchema } from './stipendSchema'

async function getStipend(
  traineeId: number,
  trainerId: number | null,
  query: unknown,
): Promise<StipendResponse> {
  const { month } = parseInput(stipendQuerySchema, query)
  const data = await readStipend(traineeId, trainerId, month)
  if (!data) throw new HttpError(404, 'Trainee not found.')
  return { ...calculateStipend(data.month, data.days), partial: data.partial }
}

export const stipendService = {
  getMine(user: AuthUser, query: unknown) {
    if (user.role !== 'Trainee') throw new HttpError(403, "You don't have access to this.")
    return getStipend(user.id, null, query)
  },
  getForTrainee(rawId: unknown, user: AuthUser, query: unknown) {
    if (!['Director', 'Admin', 'Trainer'].includes(user.role)) {
      throw new HttpError(403, "You don't have access to this.")
    }
    const id = parseId(rawId, 'Trainee id')
    return getStipend(id, user.role === 'Trainer' ? user.id : null, query)
  },
}
