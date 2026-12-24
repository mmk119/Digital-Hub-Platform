// Trainees module: Reads and updates profile and CV data.
import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import type { ProfileInput } from './profileSchema'

// trainerId: only trainees of that trainer's cohorts; sentOnly: only trainees sent to a company
export interface CvScope {
  trainerId: number | null
  sentOnly: boolean
}

interface Profile extends ProfileInput {
  userId: number
  fullName: string
  email: string
  cvFileName: string | null
  unreadable: boolean
}

export const profileRepository = {
  async get(id: number, db: PoolClient | typeof pool = pool) {
    const result = await db.query<Profile>(
      `SELECT u.UserID AS "userId", u.FullName AS "fullName", u.Email AS "email",
              p.Phone AS "phone", p.GitHubUrl AS "githubUrl", p.LinkedinUrl AS "linkedinUrl",
              p.PortfolioUrl AS "portfolioUrl", p.Bio AS "bio", p.Skills AS "skills",
              regexp_replace(p.CvFilePath, '^.*/', '') AS "cvFileName",
              (p.CvFilePath IS NOT NULL AND COALESCE(p.CvText, '') = '') AS "unreadable"
       FROM Users u JOIN TraineeProfiles p ON p.UserID = u.UserID
       WHERE u.UserID = $1 AND u.Role = 'Trainee'`,
      [id],
    )
    return result.rows[0]
  },

  async update(client: PoolClient, id: number, input: ProfileInput) {
    await client.query(
      `UPDATE TraineeProfiles SET Phone = $2, GitHubUrl = $3, Bio = $4, Skills = $5,
         LinkedinUrl = $6, PortfolioUrl = $7, UpdatedAt = NOW()
       WHERE UserID = $1`,
      [
        id,
        input.phone,
        input.githubUrl,
        input.bio,
        input.skills,
        input.linkedinUrl,
        input.portfolioUrl,
      ],
    )
  },

  async findCvPath(id: number, scope: CvScope, client?: PoolClient) {
    const db = client ?? pool
    const result = await db.query<{ path: string | null }>(
      `SELECT p.CvFilePath AS "path" FROM TraineeProfiles p
       JOIN Users u ON u.UserID = p.UserID
       WHERE p.UserID = $1 AND u.Role = 'Trainee'
         AND ($2::int IS NULL OR EXISTS (
           SELECT 1 FROM Enrollments e JOIN CohortStaff s ON s.CohortID = e.CohortID
           WHERE e.TraineeID = p.UserID AND s.UserID = $2
         ))
         AND (NOT $3::boolean OR EXISTS (
           SELECT 1 FROM Matches m WHERE m.TraineeID = p.UserID AND m.SentAt IS NOT NULL
         )) ${client ? 'FOR UPDATE OF p' : ''}`,
      [id, scope.trainerId, scope.sentOnly],
    )
    return result.rows[0]
  },

  async replace(client: PoolClient, id: number, path: string, text: string) {
    await client.query(
      `UPDATE TraineeProfiles SET CvFilePath = $2, CvText = $3, UpdatedAt = NOW()
       WHERE UserID = $1`,
      [id, path, text],
    )
  },
}
