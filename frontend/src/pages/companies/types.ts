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

export interface CompanyHiringRequest {
  hiringRequestId: number
  roleTitle: string
  developersNeeded: number
  deadline: string | null
  status: 'Open' | 'Matching' | 'Sent' | 'Closed' | 'Cancelled'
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
