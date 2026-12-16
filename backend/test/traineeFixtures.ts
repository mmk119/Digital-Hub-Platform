import { randomUUID } from 'node:crypto'

export function newTrainee() {
  return {
    fullName: 'Test Trainee',
    email: `scrum28-${randomUUID()}@example.test`,
    temporaryPassword: randomUUID(),
    cohortId: 4,
    joinedAt: '2026-10-15',
  }
}

export const upcoming = { cohortId: 5, joinedAt: '2027-03-15' }
