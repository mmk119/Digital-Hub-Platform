-- Digital-Hub Platform
-- cohorts and trainees: Cohorts, Tracks, CohortStaff, TraineeProfiles, Enrollments


-- Full stack, Mobile development, English, Life skills
-- a cohort track is what a whole cohort studies (Full stack, Mobile development);
-- English and Life skills are subjects every cohort takes
CREATE TABLE Tracks (
    TrackID SERIAL PRIMARY KEY,
    TrackName VARCHAR(50) NOT NULL UNIQUE,
    IsCohortTrack BOOLEAN NOT NULL DEFAULT FALSE
);


CREATE TABLE Cohorts (
    CohortID SERIAL PRIMARY KEY,
    CohortNumber INT NOT NULL UNIQUE,   -- cohort 4 is CohortNumber 4
    TrackID INT NOT NULL,               -- one track per cohort: every trainee in it studies this track
    StartDate DATE NOT NULL,
    EndDate DATE NOT NULL,
    Status cohort_status NOT NULL DEFAULT 'Upcoming',   -- a new cohort starts empty
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_cohort_number CHECK (CohortNumber > 0),
    CONSTRAINT chk_cohort_dates CHECK (EndDate > StartDate),
    FOREIGN KEY (TrackID) REFERENCES Tracks(TrackID)
        ON DELETE RESTRICT
);


-- who teaches which cohort, in which track, and as what (Lead, Instructor or Assistant)
-- a trainer can be Lead in one cohort and Assistant in another, so the position lives here
CREATE TABLE CohortStaff (
    CohortStaffID SERIAL PRIMARY KEY,
    CohortID INT NOT NULL,
    TrackID INT NOT NULL,
    UserID INT NOT NULL,
    Position staff_position NOT NULL,

    UNIQUE (CohortID, TrackID, UserID),   -- the same trainer can't be added twice to the same track
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE CASCADE,
    FOREIGN KEY (TrackID) REFERENCES Tracks(TrackID)
        ON DELETE RESTRICT,
    FOREIGN KEY (UserID) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);


-- extra details for trainee users, used by the CV view and the AI matching
CREATE TABLE TraineeProfiles (
    UserID INT PRIMARY KEY,   -- also the FK: one profile per trainee (1:1)
    Phone VARCHAR(30),
    GitHubUrl VARCHAR(255),
    LinkedinUrl VARCHAR(255) NULL,
    PortfolioUrl VARCHAR(255) NULL,
    Bio TEXT,
    Skills TEXT,          -- plain text, ex: React, Node.js, PostgreSQL
    CvFilePath VARCHAR(255),
    CvText TEXT,          -- the text read from the CV file, for the AI
    UpdatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (UserID) REFERENCES Users(UserID)
        ON DELETE CASCADE
);


-- junction table: breaks the M:N between trainees and cohorts
-- a trainee can leave a cohort and rejoin a later one, the old row stays as history
CREATE TABLE Enrollments (
    EnrollmentID SERIAL PRIMARY KEY,
    TraineeID INT NOT NULL,
    CohortID INT NOT NULL,
    Status enrollment_status NOT NULL DEFAULT 'Enrolled',
    JoinedAt DATE NOT NULL,
    LeftAt DATE,   -- empty while the trainee is still in the cohort

    UNIQUE (TraineeID, CohortID),
    CONSTRAINT chk_enrollment_dates CHECK (LeftAt IS NULL OR LeftAt >= JoinedAt),
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE RESTRICT
);

-- a partial unique index: only one ACTIVE enrollment per trainee,
-- graduated and dropped rows are not counted, so the history can have many
CREATE UNIQUE INDEX one_active_enrollment ON Enrollments(TraineeID)
    WHERE Status IN ('Enrolled', 'InTraining');

CREATE INDEX idx_enrollments_cohort ON Enrollments(CohortID);
