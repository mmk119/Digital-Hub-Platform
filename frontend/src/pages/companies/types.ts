export interface Company {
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

export interface CompanyListItem extends Company {
  placedCount: number
  keptCount: number
}

export type HiringStatus = 'Open' | 'Matching' | 'Sent' | 'Closed' | 'Cancelled'

export interface CompanyHiringRequest {
  hiringRequestId: number
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: HiringStatus
  createdAt: string
}

export interface CompanyPlacement {
  placementId: number
  traineeId: number
  traineeName: string
  hiringRequestId: number
  roleTitle: string
  startDate: string
  endDate: string | null
  outcome: 'InInternship' | 'Kept' | 'NotKept' | 'Left'
}

export interface CompanyProfile extends CompanyListItem {
  hiringRequests: CompanyHiringRequest[]
  placements: CompanyPlacement[]
}

export interface CompanyBody {
  companyName: string
  description?: string
  field?: string
  location?: string
  contactName: string
  contactRole?: string
  contactPhone?: string
  contactEmail: string
}

export interface CompanyQuery {
  search?: string
  field?: string
}

// Hiring requests

export interface HiringRequestListItem extends CompanyHiringRequest {
  companyId: number
  companyName: string
  createdBy: number
  sentCount: number
  acceptedCount: number
}

export interface HiringRequestDetail extends HiringRequestListItem {
  jdUrl: string
  warning: string | null
}

export interface HiringRequestBody {
  companyId: number
  roleTitle: string
  developersNeeded: number
  deadline?: string
  jd: File
}

export interface HiringRequestQuery {
  status?: HiringStatus
  companyId?: number
}

export interface HiringRequestStatusBody {
  status: 'Cancelled' | 'Closed'
}
