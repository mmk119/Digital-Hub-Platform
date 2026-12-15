-- Digital-Hub Platform
-- the ENUM types: a column with one of these types only accepts the values listed here
-- run every migration and seed in order with: npm run db:reset

CREATE TYPE user_role AS ENUM ('Director', 'Admin', 'Trainer', 'EmploymentOfficer', 'Trainee');

CREATE TYPE cohort_status AS ENUM ('Upcoming', 'InTraining', 'Closed');

-- Lead confirms grades and matches trainees, Instructor teaches, Assistant helps and drafts grades
CREATE TYPE staff_position AS ENUM ('Lead', 'Instructor', 'Assistant');

CREATE TYPE enrollment_status AS ENUM ('Enrolled', 'InTraining', 'Graduated', 'Dropped');

-- onsite or remote is decided for the whole class, once a day
CREATE TYPE attendance_mode AS ENUM ('Onsite', 'Remote');

CREATE TYPE attendance_status AS ENUM ('Present', 'Late', 'Absent', 'Excused');

CREATE TYPE request_status AS ENUM ('Pending', 'Approved', 'Rejected');

CREATE TYPE assignment_type AS ENUM ('Assignment', 'Project');

-- trainees never see a Draft grade, the lead trainer confirms it first
CREATE TYPE grade_status AS ENUM ('Draft', 'Confirmed');

CREATE TYPE announcement_audience AS ENUM ('All', 'Cohort', 'Track', 'Staff');

CREATE TYPE hiring_status AS ENUM ('Open', 'Matching', 'Sent', 'Closed', 'Cancelled');

-- AI = suggested by the AI, Lead = added by hand by the lead trainer
CREATE TYPE match_source AS ENUM ('AI', 'Lead');

CREATE TYPE match_status AS ENUM ('Suggested', 'Removed', 'Sent', 'Accepted', 'NotAccepted');

CREATE TYPE placement_outcome AS ENUM ('InInternship', 'Kept', 'NotKept', 'Left');
