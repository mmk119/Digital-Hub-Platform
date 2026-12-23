-- Digital-Hub Platform
-- companies and placement: Companies, HiringRequests, Matches, Placements


-- company profiles, created by the employment officer
-- the track record (taken, kept, not kept) is counted from Placements, it is not saved here
CREATE TABLE Companies (
    CompanyID SERIAL PRIMARY KEY,
    CompanyName VARCHAR(150) NOT NULL UNIQUE,
    Description TEXT,         -- what the company does
    Field VARCHAR(100),       -- ex: Fintech
    Location VARCHAR(100),
    ContactName VARCHAR(100) NOT NULL,
    ContactRole VARCHAR(100),
    ContactPhone VARCHAR(30),
    ContactEmail VARCHAR(150),
    CreatedBy INT NOT NULL,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX companies_name_lower_key ON Companies (LOWER(CompanyName));


-- a company asks for a number of developers, with a job description (JD) file or pasted text
CREATE TABLE HiringRequests (
    HiringRequestID SERIAL PRIMARY KEY,
    CompanyID INT NOT NULL,
    RoleTitle VARCHAR(150) NOT NULL,
    DevelopersNeeded INT NOT NULL,
    Deadline DATE,
    JdFilePath VARCHAR(255),
    JdText TEXT,   -- extracted or pasted text, for the AI
    Status hiring_status NOT NULL DEFAULT 'Open',
    CreatedBy INT NOT NULL,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_developers_needed CHECK (DevelopersNeeded > 0),
    CONSTRAINT chk_jd_given CHECK (JdFilePath IS NOT NULL OR NULLIF(TRIM(JdText), '') IS NOT NULL),
    FOREIGN KEY (CompanyID) REFERENCES Companies(CompanyID)
        ON DELETE RESTRICT,
    FOREIGN KEY (CreatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);


-- junction table: trainees suggested by the AI or added by the lead trainer for a request
-- Suggested and Removed stay with the lead, the officer only sees them after they are Sent
CREATE TABLE Matches (
    MatchID SERIAL PRIMARY KEY,
    HiringRequestID INT NOT NULL,
    TraineeID INT NOT NULL,
    Source match_source NOT NULL,
    AiScore INT,      -- 0 to 100, only when the AI suggested it
    AiReason TEXT,    -- the AI's one line reason
    AddedBy INT NOT NULL,   -- the lead trainer who ran the AI or added the trainee
    Status match_status NOT NULL DEFAULT 'Suggested',
    SentAt TIMESTAMP,
    AnsweredAt TIMESTAMP,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (HiringRequestID, TraineeID),   -- a trainee appears once per request
    CONSTRAINT chk_ai_score CHECK (AiScore IS NULL OR AiScore BETWEEN 0 AND 100),
    CONSTRAINT chk_ai_fields CHECK (Source = 'AI' OR (AiScore IS NULL AND AiReason IS NULL)),
    -- once Sent (and after), the send time must be there
    CONSTRAINT chk_match_sent CHECK (Status IN ('Suggested', 'Removed') OR SentAt IS NOT NULL),
    -- Accepted and NotAccepted are the company's answer, so they need the answer time
    CONSTRAINT chk_match_answer CHECK ((Status IN ('Accepted', 'NotAccepted')) = (AnsweredAt IS NOT NULL)),
    FOREIGN KEY (HiringRequestID) REFERENCES HiringRequests(HiringRequestID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TraineeID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (AddedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_matches_trainee ON Matches(TraineeID);


-- an accepted match becomes a placement (1:1 with Matches)
-- the trainee and the company come through the match, so they are not saved twice
-- the service checks the match is Accepted and the trainee has only one active placement
CREATE TABLE Placements (
    PlacementID SERIAL PRIMARY KEY,
    MatchID INT NOT NULL UNIQUE,   -- UNIQUE makes it 1:1 with Matches
    StartDate DATE NOT NULL,
    EndDate DATE,   -- empty while the internship is running
    Outcome placement_outcome NOT NULL DEFAULT 'InInternship',
    UpdatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_placement_dates CHECK (EndDate IS NULL OR EndDate >= StartDate),
    FOREIGN KEY (MatchID) REFERENCES Matches(MatchID)
        ON DELETE RESTRICT
);
