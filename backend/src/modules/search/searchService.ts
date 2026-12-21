// Search module service: each role only finds what it can open (SCRUM-96).
//   Director: everything
//   Admin: trainees, cohorts and companies
//   Trainer: trainees and cohorts of their own cohorts, hiring requests only as a lead trainer
//   Employment officer: companies and hiring requests
// requireRole already sends a trainee away with 403.

import { parseInput } from '../../common/schemas'
import { isLeadTrainer } from '../../middleware/access'
import type { AuthUser } from '../../middleware/auth'
import { cohortNumberIn, likePattern, prefixPattern, searchQuerySchema } from './searchSchema'
import { searchRepository } from './searchRepository'

export async function search(query: unknown, user: AuthUser) {
  const { q } = parseInput(searchQuerySchema, query)
  const pattern = likePattern(q)

  const isTrainer = user.role === 'Trainer'
  const trainerId = isTrainer ? user.id : null

  const findsPeople = user.role === 'Director' || user.role === 'Admin' || isTrainer
  const findsCompanies = ['Director', 'Admin', 'EmploymentOfficer'].includes(user.role)
  const findsRequests =
    user.role === 'Director' ||
    user.role === 'EmploymentOfficer' ||
    (isTrainer && (await isLeadTrainer(user.id)))

  // The four groups run at the same time
  const [trainees, cohorts, companies, hiringRequests] = await Promise.all([
    findsPeople ? searchRepository.findTrainees(q, pattern, trainerId) : [],
    findsPeople ? searchRepository.findCohorts(prefixPattern(q), cohortNumberIn(q), trainerId) : [],
    findsCompanies ? searchRepository.findCompanies(q, pattern) : [],
    findsRequests ? searchRepository.findHiringRequests(q, pattern) : [],
  ])

  return { trainees, cohorts, companies, hiringRequests }
}
