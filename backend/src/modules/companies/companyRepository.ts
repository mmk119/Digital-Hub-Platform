import { pool } from '../../db/database'
import type { CompanyBody, CompanyQuery } from './companySchema'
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
  deadline: string
  status: 'Open' | 'Matching' | 'Sent' | 'Closed' | 'Cancelled'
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
      ($1::text IS NULL OR c.CompanyName ILIKE '%' || $1 || '%')
      AND
      ($2::text IS NULL OR c.Field ILIKE $2)
    GROUP BY c.CompanyID
    ORDER BY c.CompanyName ASC
    `,
    [query.search ?? null, query.field ?? null],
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
