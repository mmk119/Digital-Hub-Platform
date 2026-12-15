-- Digital-Hub Platform
-- announcements from the director or the admin


CREATE TABLE Announcements (
    AnnouncementID SERIAL PRIMARY KEY,
    AuthorID INT NOT NULL,
    Title VARCHAR(150) NOT NULL,
    Body TEXT NOT NULL,
    Audience announcement_audience NOT NULL,
    CohortID INT,   -- only for the Cohort and Track audiences
    TrackID INT,    -- only for the Track audience
    IsPinned BOOLEAN NOT NULL DEFAULT FALSE,
    PublishedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- the cohort and track must match who the announcement is for
    CONSTRAINT chk_announcement_audience CHECK (
        (Audience IN ('All', 'Staff') AND CohortID IS NULL AND TrackID IS NULL) OR
        (Audience = 'Cohort' AND CohortID IS NOT NULL AND TrackID IS NULL) OR
        (Audience = 'Track' AND CohortID IS NOT NULL AND TrackID IS NOT NULL)
    ),
    FOREIGN KEY (AuthorID) REFERENCES Users(UserID)
        ON DELETE RESTRICT,
    FOREIGN KEY (CohortID) REFERENCES Cohorts(CohortID)
        ON DELETE RESTRICT,
    FOREIGN KEY (TrackID) REFERENCES Tracks(TrackID)
        ON DELETE RESTRICT
);
