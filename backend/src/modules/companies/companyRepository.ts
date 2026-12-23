import type { PoolClient } from 'pg'
import { pool } from '../../db/database'
import { escapeLike, likePattern } from '../../utils/like'
import type {
  CompanyBody,
  CompanyQuery,
  HiringRequestBody,
  HiringRequestQuery,
  HiringRequestStatus,
  HiringStatus,
} from './companySchema'

export type Company = {
  companyId: number
  companyName: string
  description: string | null
  field: string | null
  location: string | null
  contactName: string
  contactRole: string | null
  contactPhone: string | null
  contactEmail: string | null
  createdBy: number
  createdAt: string
}

export type CompanyListItem = Company & {
  placedCount: number
  keptCount: number
}

export type CompanyHiringRequest = {
  hiringRequestId: number
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: HiringStatus
  createdAt: string
}

export type CompanyPlacement = {
  placementId: number
  traineeId: number
  traineeName: string
  hiringRequestId: number
  roleTitle: string
  startDate: string
  endDate: string | null
  outcome: 'InInternship' | 'Kept' | 'NotKept' | 'Left'
}

export type HiringRequest = {
  hiringRequestId: number
  companyId: number
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  jdFilePath: string | null
  jdText: string | null
  status: HiringStatus
  createdBy: number
  createdAt: string
}

export type HiringRequestListItem = {
  hiringRequestId: number
  companyId: number
  companyName: string
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: HiringStatus
  createdBy: number
  createdAt: string
  sentCount: number
  acceptedCount: number
}

export type HiringRequestDetail = HiringRequestListItem & {
  jdFilePath: string | null
  jdText: string | null
}

export async function findCompanies(query: CompanyQuery): Promise<CompanyListItem[]> {
  const result = await pool.query<CompanyListItem>(
    `
    SELECT
      c.CompanyID AS "companyId",
      c.CompanyName AS "companyName",
      c.Description AS "description",
      c.Field AS "field",
      c.Location AS "location",
      c.ContactName AS "contactName",
      c.ContactRole AS "contactRole",
      c.ContactPhone AS "contactPhone",
      c.ContactEmail AS "contactEmail",
      c.CreatedBy AS "createdBy",
      c.CreatedAt AS "createdAt",
      COUNT(p.PlacementID)::int AS "placedCount",
      COUNT(p.PlacementID) FILTER (
        WHERE p.Outcome = 'Kept'
      )::int AS "keptCount"
    FROM Companies c
    LEFT JOIN HiringRequests hr
      ON hr.CompanyID = c.CompanyID
    LEFT JOIN Matches m
      ON m.HiringRequestID = hr.HiringRequestID
    LEFT JOIN Placements p
      ON p.MatchID = m.MatchID
    WHERE
      ($1::text IS NULL OR c.CompanyName ILIKE $1)
      AND
      ($2::text IS NULL OR c.Field ILIKE $2)
    GROUP BY c.CompanyID
    ORDER BY c.CompanyName ASC
    `,
    [query.search ? likePattern(query.search) : null, query.field ? escapeLike(query.field) : null],
  )

  return result.rows
}

export async function findCompanyById(id: number): Promise<Company | null> {
  const result = await pool.query<Company>(
    `
    SELECT
      CompanyID AS "companyId",
      CompanyName AS "companyName",
      Description AS "description",
      Field AS "field",
      Location AS "location",
      ContactName AS "contactName",
      ContactRole AS "contactRole",
      ContactPhone AS "contactPhone",
      ContactEmail AS "contactEmail",
      CreatedBy AS "createdBy",
      CreatedAt AS "createdAt"
    FROM Companies
    WHERE CompanyID = $1
    `,
    [id],
  )

  return result.rows[0] ?? null
}

export async function findCompanyHiringRequests(
  companyId: number,
): Promise<CompanyHiringRequest[]> {
  const result = await pool.query<CompanyHiringRequest>(
    `
    SELECT
      HiringRequestID AS "hiringRequestId",
      RoleTitle AS "roleTitle",
      DevelopersNeeded AS "developersNeeded",
      Deadline AS "deadline",
      Status AS "status",
      CreatedAt AS "createdAt"
    FROM HiringRequests
    WHERE CompanyID = $1
    ORDER BY CreatedAt DESC
    `,
    [companyId],
  )

  return result.rows
}

export async function findCompanyPlacements(companyId: number): Promise<CompanyPlacement[]> {
  const result = await pool.query<CompanyPlacement>(
    `
    SELECT
      p.PlacementID AS "placementId",
      m.TraineeID AS "traineeId",
      u.FullName AS "traineeName",
      hr.HiringRequestID AS "hiringRequestId",
      hr.RoleTitle AS "roleTitle",
      p.StartDate AS "startDate",
      p.EndDate AS "endDate",
      p.Outcome AS "outcome"
    FROM Placements p
    INNER JOIN Matches m
      ON m.MatchID = p.MatchID
    INNER JOIN Users u
      ON u.UserID = m.TraineeID
    INNER JOIN HiringRequests hr
      ON hr.HiringRequestID = m.HiringRequestID
    WHERE hr.CompanyID = $1
    ORDER BY p.StartDate DESC, p.PlacementID DESC
    `,
    [companyId],
  )

  return result.rows
}

export async function createCompany(body: CompanyBody, createdBy: number): Promise<Company> {
  const result = await pool.query<Company>(
    `
    INSERT INTO Companies (
      CompanyName,
      Description,
      Field,
      Location,
      ContactName,
      ContactRole,
      ContactPhone,
      ContactEmail,
      CreatedBy
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING
      CompanyID AS "companyId",
      CompanyName AS "companyName",
      Description AS "description",
      Field AS "field",
      Location AS "location",
      ContactName AS "contactName",
      ContactRole AS "contactRole",
      ContactPhone AS "contactPhone",
      ContactEmail AS "contactEmail",
      CreatedBy AS "createdBy",
      CreatedAt AS "createdAt"
    `,
    [
      body.companyName,
      body.description ?? null,
      body.field ?? null,
      body.location ?? null,
      body.contactName,
      body.contactRole ?? null,
      body.contactPhone ?? null,
      body.contactEmail,
      createdBy,
    ],
  )

  return result.rows[0]
}

export async function updateCompany(id: number, body: CompanyBody): Promise<Company | null> {
  const result = await pool.query<Company>(
    `
    UPDATE Companies
    SET
      CompanyName = $1,
      Description = $2,
      Field = $3,
      Location = $4,
      ContactName = $5,
      ContactRole = $6,
      ContactPhone = $7,
      ContactEmail = $8
    WHERE CompanyID = $9
    RETURNING
      CompanyID AS "companyId",
      CompanyName AS "companyName",
      Description AS "description",
      Field AS "field",
      Location AS "location",
      ContactName AS "contactName",
      ContactRole AS "contactRole",
      ContactPhone AS "contactPhone",
      ContactEmail AS "contactEmail",
      CreatedBy AS "createdBy",
      CreatedAt AS "createdAt"
    `,
    [
      body.companyName,
      body.description ?? null,
      body.field ?? null,
      body.location ?? null,
      body.contactName,
      body.contactRole ?? null,
      body.contactPhone ?? null,
      body.contactEmail,
      id,
    ],
  )

  return result.rows[0] ?? null
}

// List hiring requests with company names and match counts.
export async function findHiringRequests(
  query: HiringRequestQuery,
): Promise<HiringRequestListItem[]> {
  const result = await pool.query<HiringRequestListItem>(
    `
    SELECT
      hr.HiringRequestID AS "hiringRequestId",
      hr.CompanyID AS "companyId",
      c.CompanyName AS "companyName",
      hr.RoleTitle AS "roleTitle",
      hr.DevelopersNeeded AS "developersNeeded",
      hr.Deadline AS "deadline",
      hr.Status AS "status",
      hr.CreatedBy AS "createdBy",
      hr.CreatedAt AS "createdAt",
      COUNT(m.MatchID) FILTER (
        WHERE m.Status IN ('Sent', 'Accepted', 'NotAccepted')
      )::int AS "sentCount",
      COUNT(m.MatchID) FILTER (
        WHERE m.Status = 'Accepted'
      )::int AS "acceptedCount"
    FROM HiringRequests hr
    INNER JOIN Companies c
      ON c.CompanyID = hr.CompanyID
    LEFT JOIN Matches m
      ON m.HiringRequestID = hr.HiringRequestID
    WHERE
      ($1::hiring_status IS NULL OR hr.Status = $1)
      AND
      ($2::int IS NULL OR hr.CompanyID = $2)
    GROUP BY hr.HiringRequestID, c.CompanyName
    ORDER BY hr.CreatedAt DESC, hr.HiringRequestID DESC
    `,
    [query.status ?? null, query.companyId ?? null],
  )

  return result.rows
}

// Get one hiring request with its stored JD information.
export async function findHiringRequestById(id: number): Promise<HiringRequestDetail | null> {
  const result = await pool.query<HiringRequestDetail>(
    `
    SELECT
      hr.HiringRequestID AS "hiringRequestId",
      hr.CompanyID AS "companyId",
      c.CompanyName AS "companyName",
      hr.RoleTitle AS "roleTitle",
      hr.DevelopersNeeded AS "developersNeeded",
      hr.Deadline AS "deadline",
      hr.JdFilePath AS "jdFilePath",
      hr.JdText AS "jdText",
      hr.Status AS "status",
      hr.CreatedBy AS "createdBy",
      hr.CreatedAt AS "createdAt",
      COUNT(m.MatchID) FILTER (
        WHERE m.Status IN ('Sent', 'Accepted', 'NotAccepted')
      )::int AS "sentCount",
      COUNT(m.MatchID) FILTER (
        WHERE m.Status = 'Accepted'
      )::int AS "acceptedCount"
    FROM HiringRequests hr
    INNER JOIN Companies c
      ON c.CompanyID = hr.CompanyID
    LEFT JOIN Matches m
      ON m.HiringRequestID = hr.HiringRequestID
    WHERE hr.HiringRequestID = $1
    GROUP BY hr.HiringRequestID, c.CompanyName
    `,
    [id],
  )

  return result.rows[0] ?? null
}

// Save the request and the text extracted from its JD.
export async function createHiringRequest(
  body: HiringRequestBody,
  jdFilePath: string | null,
  jdText: string,
  createdBy: number,
): Promise<HiringRequest> {
  const result = await pool.query<HiringRequest>(
    `
    INSERT INTO HiringRequests (
      CompanyID,
      RoleTitle,
      DevelopersNeeded,
      Deadline,
      JdFilePath,
      JdText,
      CreatedBy
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING
      HiringRequestID AS "hiringRequestId",
      CompanyID AS "companyId",
      RoleTitle AS "roleTitle",
      DevelopersNeeded AS "developersNeeded",
      Deadline AS "deadline",
      JdFilePath AS "jdFilePath",
      JdText AS "jdText",
      Status AS "status",
      CreatedBy AS "createdBy",
      CreatedAt AS "createdAt"
    `,
    [
      body.companyId,
      body.roleTitle,
      body.developersNeeded,
      body.deadline ?? null,
      jdFilePath,
      jdText,
      createdBy,
    ],
  )

  return result.rows[0]
}

// Share the request row lock with match answers and matching changes.
export async function lockHiringRequestStatus(
  id: number,
  client: PoolClient,
): Promise<HiringStatus | null> {
  const result = await client.query<{ status: HiringStatus }>(
    'SELECT Status AS "status" FROM HiringRequests WHERE HiringRequestID = $1 FOR UPDATE',
    [id],
  )
  return result.rows[0]?.status ?? null
}

export async function hasUnansweredSentMatches(id: number, client: PoolClient): Promise<boolean> {
  const result = await client.query<{ exists: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM Matches WHERE HiringRequestID = $1 AND Status = 'Sent') AS "exists"`,
    [id],
  )
  return result.rows[0].exists
}

// Update only if the status has not changed since it was checked.
export async function updateHiringRequestStatus(
  id: number,
  status: HiringRequestStatus['status'],
  expectedStatus: HiringStatus,
  client: PoolClient,
): Promise<HiringRequest | null> {
  const result = await client.query<HiringRequest>(
    `
    UPDATE HiringRequests
    SET Status = $1
    WHERE HiringRequestID = $2
      AND Status = $3
    RETURNING
      HiringRequestID AS "hiringRequestId",
      CompanyID AS "companyId",
      RoleTitle AS "roleTitle",
      DevelopersNeeded AS "developersNeeded",
      Deadline AS "deadline",
      JdFilePath AS "jdFilePath",
      JdText AS "jdText",
      Status AS "status",
      CreatedBy AS "createdBy",
      CreatedAt AS "createdAt"
    `,
    [status, id, expectedStatus],
  )

  return result.rows[0] ?? null
}
