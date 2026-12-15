-- Digital-Hub Platform
-- assignments, grades and projects: Assignments, AssignmentResults, Teams, TeamMembers
-- the files stay on Google Classroom, here we only keep the records around them


CREATE TABLE Assignments (
    AssignmentID SERIAL PRIMARY KEY,
    CohortID INT NOT NULL,
    TrackID INT NOT NULL,
    Title VARCHAR(150) NOT NULL,
    Type assignment_type NOT NULL,
    GivenDate DATE NOT NULL,
    DueDate DATE NOT NULL,
    MaxGrade DECIMAL(5,2) NOT NULL,
    ClassroomUrl VARCHAR(255),   -- the post on Google Classroom
    CreatedBy INT NOT NULL,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_assignment_dates CHECK (DueDate >= GivenDate),
    CONSTRAINT chk_max_grade CHECK (MaxGrade > 0),
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TrackID) REFERENCES Tracks(TrackID)
        ON DELETE RESTRICT,
    FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);


-- junction table: one row per trainee per assignment (submission, grade and comment)
-- late is not saved, it is SubmittedAt after DueDate, worked out when we read
CREATE TABLE AssignmentResults (
    AssignmentID INT NOT NULL,
    TraineeID INT NOT NULL,
    SubmittedAt TIMESTAMP,   -- empty if not submitted
    Grade DECIMAL(5,2),      -- the service checks it is not above MaxGrade
    Comment TEXT,            -- the only part the trainee can see
    Status grade_status NOT NULL DEFAULT 'Draft',
    GradedBy INT,
    ConfirmedBy INT,         -- the lead trainer
    UpdatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (AssignmentID, TraineeID),
    CONSTRAINT chk_grade CHECK (Grade >= 0),
    -- a Confirmed grade has a grade and the lead who confirmed it, a Draft has no confirmer
    CONSTRAINT chk_grade_confirmed CHECK (
        ((Status = 'Confirmed') = (ConfirmedBy IS NOT NULL))
        AND (Status = 'Draft' OR Grade IS NOT NULL)
    ),
    FOREIGN KEY (AssignmentID) REFERENCES Assignments(AssignmentID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (GradedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (ConfirmedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_assignment_results_trainee ON AssignmentResults(TraineeID);


-- teams for assignments of type Project, with one review at the end
CREATE TABLE Teams (
    TeamID SERIAL PRIMARY KEY,
    AssignmentID INT NOT NULL,
    TeamName VARCHAR(100) NOT NULL,
    ReviewComment TEXT,
    ReviewedBy INT,
    ReviewedAt TIMESTAMP,

    UNIQUE (AssignmentID, TeamName),   -- two teams of the same project can't have the same name
    CONSTRAINT chk_team_review CHECK ((ReviewedBy IS NULL) = (ReviewedAt IS NULL)),
    FOREIGN KEY (AssignmentID) REFERENCES Assignments(AssignmentID)
        ON DELETE RESTRICT,
    FOREIGN KEY (ReviewedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);


-- junction table: breaks the M:N between teams and trainees
-- the service checks that a trainee is in only one team per project
CREATE TABLE TeamMembers (
    TeamID INT NOT NULL,
    TraineeID INT NOT NULL,

    PRIMARY KEY (TeamID, TraineeID),
    FOREIGN KEY (TeamID) REFERENCES Teams(TeamID)
        ON DELETE CASCADE,
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);
