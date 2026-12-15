-- Digital-Hub Platform
-- accounts and settings: Users, RefreshTokens, AuditLogs, Settings


-- everyone who logs in: staff and trainees
-- there is no "lead trainer" role here, the position depends on the cohort (see CohortStaff)
CREATE TABLE Users (
    UserID SERIAL PRIMARY KEY,
    FullName VARCHAR(100) NOT NULL,
    Email VARCHAR(150) NOT NULL UNIQUE,
    PasswordHash VARCHAR(255) NOT NULL,   -- we only store the bcrypt hash, never the password
    Role user_role NOT NULL,
    IsActive BOOLEAN NOT NULL DEFAULT TRUE,   -- people who leave are deactivated, their history stays
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- login refresh tokens, we only keep the SHA-256 hash of each token
CREATE TABLE RefreshTokens (
    RefreshTokenID BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    UserID INT NOT NULL,
    TokenHash VARCHAR(64) NOT NULL UNIQUE,
    CreatedAt TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ExpiresAt TIMESTAMPTZ NOT NULL,
    RevokedAt TIMESTAMPTZ,

    CONSTRAINT chk_refresh_token_hash CHECK (TokenHash ~ '^[a-f0-9]{64}$'),
    CONSTRAINT chk_refresh_token_expiration CHECK (ExpiresAt > CreatedAt),
    CONSTRAINT chk_refresh_token_revocation CHECK (RevokedAt IS NULL OR RevokedAt >= CreatedAt),
    CONSTRAINT fk_refresh_token_user FOREIGN KEY (UserID) REFERENCES Users(UserID)
        ON DELETE CASCADE
);

CREATE INDEX idx_refresh_tokens_user ON RefreshTokens(UserID);


-- important actions (who did what and when), rows are only added, never changed
CREATE TABLE AuditLogs (
    AuditLogID BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    UserID INT,   -- null for a failed login, nobody is logged in yet
    Action VARCHAR(50) NOT NULL,   -- ex: attendance.correct
    Entity VARCHAR(50),            -- the table that changed
    EntityID INT,                  -- the row that changed
    Details JSONB,
    CreatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (UserID) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);

CREATE INDEX idx_audit_logs_user ON AuditLogs(UserID);


-- settings the director can change, like the minimum attendance rate
CREATE TABLE Settings (
    SettingKey VARCHAR(50) PRIMARY KEY,   -- ex: min_attendance_rate
    SettingValue TEXT NOT NULL,
    UpdatedBy INT,
    UpdatedAt TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (UpdatedBy) REFERENCES Users(UserID)
        ON DELETE RESTRICT
);
