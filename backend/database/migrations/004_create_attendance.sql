-- Digital-Hub Platform
-- schedule and attendance: GuestSpeakers, the schedule table, AttendanceDays, AttendanceRecords, AbsenceRequests, Holidays


-- guests for life skills workshops, they don't get an account
CREATE TABLE GuestSpeakers (
    GuestSpeakerID SERIAL PRIMARY KEY,
    FullName VARCHAR(100) NOT NULL,
    Organization VARCHAR(100)
);


-- the schedule: each row is given by a trainer OR by a guest, never both
CREATE TABLE Sessions (
    SessionID SERIAL PRIMARY KEY,
    CohortID INT NOT NULL,
    TrackID INT NOT NULL,
    SessionDate DATE NOT NULL,
    StartTime TIME NOT NULL,
    EndTime TIME NOT NULL,
    Topic VARCHAR(150) NOT NULL,
    TrainerID INT,
    GuestSpeakerID INT,

    CONSTRAINT chk_session_times CHECK (EndTime > StartTime),
    -- exactly one of the two is set (true <> false)
    CONSTRAINT chk_session_teacher CHECK ((TrainerID IS NULL) <> (GuestSpeakerID IS NULL)),
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TrackID) REFERENCES Tracks(TrackID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TrainerID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (GuestSpeakerID) REFERENCES GuestSpeakers(GuestSpeakerID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_sessions_cohort_date ON Sessions(CohortID, SessionDate);


-- one row per cohort per day: onsite or remote belongs to the whole class,
-- so it is saved once here and not repeated on every trainee's row
CREATE TABLE AttendanceDays (
    AttendanceDayID SERIAL PRIMARY KEY,
    CohortID INT NOT NULL,
    AttendanceDate DATE NOT NULL,
    Mode attendance_mode NOT NULL DEFAULT 'Onsite',
    TakenBy INT NOT NULL,   -- the trainer who took the attendance
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (CohortID, AttendanceDate),   -- attendance is taken once a day per cohort
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TakenBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);


-- one row per trainee per attendance day
CREATE TABLE AttendanceRecords (
    AttendanceDayID INT NOT NULL,
    TraineeID INT NOT NULL,
    Status attendance_status NOT NULL DEFAULT 'Present',
    ArrivalTime TIME,   -- only for Late
    UpdatedBy INT,      -- the admin, when the sheet is corrected after the day
    UpdatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (AttendanceDayID, TraineeID),   -- a trainee can't be marked twice on the same day
    -- Late needs an arrival time, every other status must not have one
    CONSTRAINT chk_arrival_time CHECK ((Status = 'Late') = (ArrivalTime IS NOT NULL)),
    FOREIGN KEY (AttendanceDayID) REFERENCES AttendanceDays(AttendanceDayID)
        ON DELETE CASCADE,
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (UpdatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_attendance_records_trainee ON AttendanceRecords(TraineeID);


-- the trainee asks ahead of time, the admin approves or rejects
CREATE TABLE AbsenceRequests (
    AbsenceRequestID SERIAL PRIMARY KEY,
    TraineeID INT NOT NULL,
    StartDate DATE NOT NULL,
    EndDate DATE NOT NULL,
    Reason TEXT NOT NULL,
    Status request_status NOT NULL DEFAULT 'Pending',
    ReviewedBy INT,
    ReviewedAt TIMESTAMP,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_absence_dates CHECK (EndDate >= StartDate),
    -- a Pending request has no reviewer yet, an Approved or Rejected one must have one
    CONSTRAINT chk_absence_review CHECK (
        ((Status = 'Pending') = (ReviewedBy IS NULL))
        AND ((ReviewedBy IS NULL) = (ReviewedAt IS NULL))
    ),
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (ReviewedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_absence_requests_trainee ON AbsenceRequests(TraineeID);


-- public holidays (SCRUM-99): no class, so attendance is never taken and the day never counts in a rate
-- CreatedBy is the director or admin who added it, null for the seeded list
CREATE TABLE Holidays (
    HolidayDate DATE PRIMARY KEY,
    Name VARCHAR(100) NOT NULL,
    CreatedBy INT NULL,

    FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);
