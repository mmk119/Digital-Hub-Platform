// Every page in the release in one list: its address, its title, who can open it,
// and whether it shows in the sidebar. The sidebar menu is built from this list.

import type { ReactNode } from 'react'
import type { Role } from '../auth/roles'
import AbsenceRequestsPage from '../pages/attendance/AbsenceRequestsPage'
import MyAttendancePage from '../pages/attendance/MyAttendancePage'
import RegisterPage from '../pages/attendance/RegisterPage'
import TakeAttendancePage from '../pages/attendance/TakeAttendancePage'
import AddTraineePage from '../pages/cohorts/AddTraineePage'
import CohortDetailPage from '../pages/cohorts/CohortDetailPage'
import CohortFormPage from '../pages/cohorts/CohortFormPage'
import CohortsPage from '../pages/cohorts/CohortsPage'
import CompaniesPage from '../pages/companies/CompaniesPage'
import CompanyFormPage from '../pages/companies/CompanyFormPage'
import CompanyProfilePage from '../pages/companies/CompanyProfilePage'
import HiringRequestDetailPage from '../pages/companies/HiringRequestDetailPage'
import HiringRequestsPage from '../pages/companies/HiringRequestsPage'
import NewHiringRequestPage from '../pages/companies/NewHiringRequestPage'
import HolidaysPage from '../pages/holidays/HolidaysPage'
import TraineeHomePage from '../pages/home/TraineeHomePage'
import MatchingPage from '../pages/matching/MatchingPage'
import OverviewPage from '../pages/overview/OverviewPage'
import PlacementsPage from '../pages/placements/PlacementsPage'
import StaffFormPage from '../pages/staff/StaffFormPage'
import StaffPage from '../pages/staff/StaffPage'
import MyProfilePage from '../pages/trainees/MyProfilePage'
import TraineeProfilePage from '../pages/trainees/TraineeProfilePage'
import TraineesPage from '../pages/trainees/TraineesPage'

export interface AppRoute {
  path: string
  title: string
  page: ReactNode
  // Who can open the page (the server checks again, SCRUM-25)
  roles: Role[]
  // Trainers also need to be Lead in a cohort (AI matching)
  leadOnly?: boolean
  // Shows in the sidebar for these roles, in this list's order
  menu?: Role[]
}

const STAFF: Role[] = ['Director', 'Admin', 'Trainer']

export const APP_ROUTES: AppRoute[] = [
  // Mohammad
  {
    path: '/overview',
    title: 'Overview',
    page: <OverviewPage />,
    roles: ['Director', 'Admin'],
    menu: ['Director', 'Admin'],
  },
  // Abdalaziz
  {
    path: '/home',
    title: 'Home',
    page: <TraineeHomePage />,
    roles: ['Trainee'],
    menu: ['Trainee'],
  },
  // Jeneen
  {
    path: '/attendance',
    title: 'Take attendance',
    page: <TakeAttendancePage />,
    roles: ['Director', 'Trainer'],
    menu: ['Trainer'],
  },
  // Mohammad
  { path: '/cohorts', title: 'Cohorts', page: <CohortsPage />, roles: STAFF, menu: STAFF },
  { path: '/cohorts/:cohortId', title: 'Cohort', page: <CohortDetailPage />, roles: STAFF },
  // SCRUM-107: the create and edit forms open on their own page
  { path: '/cohorts/new', title: 'Create cohort', page: <CohortFormPage />, roles: ['Director'] },
  {
    path: '/cohorts/:cohortId/edit',
    title: 'Edit cohort',
    page: <CohortFormPage />,
    roles: ['Director'],
  },
  {
    path: '/cohorts/:cohortId/trainees/new',
    title: 'Add trainee',
    page: <AddTraineePage />,
    roles: ['Director', 'Admin'],
  },
  { path: '/trainees', title: 'Trainees', page: <TraineesPage />, roles: STAFF, menu: STAFF },
  // Jeneen
  {
    path: '/trainees/:traineeId',
    title: 'Trainee profile',
    page: <TraineeProfilePage />,
    roles: STAFF,
  },
  // Mohammad
  {
    path: '/staff',
    title: 'Staff accounts',
    page: <StaffPage />,
    roles: ['Director', 'Admin'],
    menu: ['Director', 'Admin'],
  },
  {
    path: '/staff/new',
    title: 'Create staff account',
    page: <StaffFormPage />,
    roles: ['Director', 'Admin'],
  },
  {
    path: '/staff/:staffId/edit',
    title: 'Edit staff account',
    page: <StaffFormPage />,
    roles: ['Director', 'Admin'],
  },
  // Jeneen
  {
    path: '/register',
    title: 'Attendance register',
    page: <RegisterPage />,
    roles: STAFF,
    menu: STAFF,
  },
  {
    path: '/absence-requests',
    title: 'Absence requests',
    page: <AbsenceRequestsPage />,
    roles: STAFF,
    menu: STAFF,
  },
  // SCRUM-99: the holiday list, kept by the director and the admin
  {
    path: '/holidays',
    title: 'Holidays',
    page: <HolidaysPage />,
    roles: ['Director', 'Admin'],
    menu: ['Director', 'Admin'],
  },
  // Abdalaziz
  {
    path: '/companies',
    title: 'Companies',
    page: <CompaniesPage />,
    roles: ['Director', 'Admin', 'EmploymentOfficer'],
    menu: ['Director', 'Admin', 'EmploymentOfficer'],
  },
  {
    path: '/companies/:companyId',
    title: 'Company profile',
    page: <CompanyProfilePage />,
    roles: ['Director', 'Admin', 'EmploymentOfficer'],
  },
  // SCRUM-107: adding and editing a company open on their own page
  {
    path: '/companies/new',
    title: 'Add company',
    page: <CompanyFormPage />,
    roles: ['Director', 'EmploymentOfficer'],
  },
  {
    path: '/companies/:companyId/edit',
    title: 'Edit company',
    page: <CompanyFormPage />,
    roles: ['Director', 'EmploymentOfficer'],
  },
  {
    path: '/hiring-requests',
    title: 'Hiring requests',
    page: <HiringRequestsPage />,
    roles: ['Director', 'EmploymentOfficer', 'Trainer'],
    leadOnly: true,
    menu: ['Director', 'EmploymentOfficer'],
  },
  {
    path: '/hiring-requests/new',
    title: 'Create hiring request',
    page: <NewHiringRequestPage />,
    roles: ['Director', 'EmploymentOfficer'],
  },
  {
    path: '/hiring-requests/:requestId',
    title: 'Hiring request',
    page: <HiringRequestDetailPage />,
    roles: ['Director', 'EmploymentOfficer', 'Trainer'],
    leadOnly: true,
  },
  // Mohammad
  {
    path: '/matching',
    title: 'AI matching',
    page: <MatchingPage />,
    roles: ['Director', 'Trainer'],
    leadOnly: true,
    menu: ['Director', 'Trainer'],
  },
  {
    path: '/matching/:requestId',
    title: 'AI matching',
    page: <MatchingPage />,
    roles: ['Director', 'Trainer'],
    leadOnly: true,
  },
  // Abdalaziz
  {
    path: '/placements',
    title: 'Placements',
    page: <PlacementsPage />,
    roles: ['Director', 'EmploymentOfficer'],
    menu: ['Director', 'EmploymentOfficer'],
  },
  // Jeneen
  {
    path: '/my-attendance',
    title: 'My attendance',
    page: <MyAttendancePage />,
    roles: ['Trainee'],
    menu: ['Trainee'],
  },
  {
    path: '/my-profile',
    title: 'My profile',
    page: <MyProfilePage />,
    roles: ['Trainee'],
    menu: ['Trainee'],
  },
]
