-- Digital-Hub Platform
-- public holidays, guest speakers, the schedule, absence requests and daily attendance for cohort 4
-- run 002_cohorts.sql first
--
-- the dates are counted from CURRENT_DATE, so the last two weeks always have data
-- (the same trick we used in the hospital seed for presentation day)
-- ISODOW is the day of the week: 1 = Monday ... 5 = Friday, 6 and 7 = the weekend


-- the Lebanese public holidays of the cohort period (SCRUM-99): no class, so no schedule and no attendance day
-- Eid al-Fitr follows the moon: these are the expected days, the admin moves them when the date is announced
INSERT INTO Holidays (HolidayDate, Name) VALUES
('2026-11-22', 'Independence Day'),
('2026-12-25', 'Christmas'),
('2027-01-01', 'New Year'),
('2027-01-06', 'Armenian Christmas'),
('2027-02-09', 'St Maroun''s Day'),
('2027-02-14', 'Rafic Hariri Memorial Day'),
('2027-03-10', 'Eid al-Fitr'),
('2027-03-11', 'Eid al-Fitr'),
('2027-03-25', 'Feast of the Annunciation');


-- GuestSpeakerID 1 and 2
INSERT INTO GuestSpeakers (FullName, Organization) VALUES
('Nadine Hourani', 'Career Steps'),
('Walid Mrad', 'Mind Matters');


-- the schedule of cohort 4, from two weeks ago to next week, Monday to Friday
-- full stack every morning: Rim on Monday and Wednesday, Mohammad Dawi on Tuesday and Thursday, Ahmad on Friday
INSERT INTO Sessions (CohortID, TrackID, SessionDate, StartTime, EndTime, Topic, TrainerID)
SELECT
    4,
    1,
    d::date,
    '09:00',
    '12:30',
    (ARRAY[
        'React forms and validation',
        'Express middleware and error handling',
        'PostgreSQL joins and indexes',
        'JWT login with httpOnly cookies',
        'Testing with node:test and Vitest',
        'Git branches and pull requests'
    ])[1 + EXTRACT(DOY FROM d)::int % 6],
    CASE EXTRACT(ISODOW FROM d)
        WHEN 1 THEN 3
        WHEN 3 THEN 3
        WHEN 2 THEN 4
        WHEN 4 THEN 4
        ELSE 6
    END
FROM generate_series(CURRENT_DATE - 14, CURRENT_DATE + 7, INTERVAL '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) <= 5
  AND NOT EXISTS (SELECT 1 FROM Holidays h WHERE h.HolidayDate = d::date);

-- English on Tuesday (Shaghig) and Thursday (Shaghaph) afternoons
INSERT INTO Sessions (CohortID, TrackID, SessionDate, StartTime, EndTime, Topic, TrainerID)
SELECT
    4,
    3,
    d::date,
    '13:00',
    '14:30',
    CASE WHEN EXTRACT(ISODOW FROM d) = 2 THEN 'Writing a cover letter' ELSE 'Interview practice' END,
    CASE WHEN EXTRACT(ISODOW FROM d) = 2 THEN 7 ELSE 8 END
FROM generate_series(CURRENT_DATE - 14, CURRENT_DATE + 7, INTERVAL '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) IN (2, 4)
  AND NOT EXISTS (SELECT 1 FROM Holidays h WHERE h.HolidayDate = d::date);

-- mobile development with Yehya on Wednesday afternoons
INSERT INTO Sessions (CohortID, TrackID, SessionDate, StartTime, EndTime, Topic, TrainerID)
SELECT 4, 2, d::date, '13:00', '15:00', 'React Native screens and navigation', 5
FROM generate_series(CURRENT_DATE - 14, CURRENT_DATE + 7, INTERVAL '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) = 3
  AND NOT EXISTS (SELECT 1 FROM Holidays h WHERE h.HolidayDate = d::date);

-- life skills with a guest on Friday afternoons (no trainer: the CHECK wants exactly one of the two)
INSERT INTO Sessions (CohortID, TrackID, SessionDate, StartTime, EndTime, Topic, GuestSpeakerID)
SELECT
    4,
    4,
    d::date,
    '13:00',
    '15:00',
    CASE WHEN EXTRACT(WEEK FROM d)::int % 2 = 0 THEN 'Time management' ELSE 'Handling stress at work' END,
    CASE WHEN EXTRACT(WEEK FROM d)::int % 2 = 0 THEN 1 ELSE 2 END
FROM generate_series(CURRENT_DATE - 14, CURRENT_DATE + 7, INTERVAL '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) = 5
  AND NOT EXISTS (SELECT 1 FROM Holidays h WHERE h.HolidayDate = d::date);


-- absence requests, reviewed by Razan (2)
-- date_trunc('week', ...) is the Monday of this week, so "monday - 6" is last Tuesday
INSERT INTO AbsenceRequests (TraineeID, StartDate, EndDate, Reason, Status, ReviewedBy, ReviewedAt, CreatedAt)
SELECT TraineeID, StartDate, EndDate, Reason, Status::request_status, ReviewedBy, ReviewedAt, CreatedAt
FROM (
    SELECT date_trunc('week', CURRENT_DATE)::date AS monday
) AS w
CROSS JOIN LATERAL (VALUES
    -- approved: these days show as Excused on the sheet
    (17, w.monday - 6, w.monday - 6, 'Doctor appointment', 'Approved', 2, w.monday - 8 + TIME '10:00', w.monday - 9 + TIME '18:30'),
    (14, w.monday - 4, w.monday - 4, 'Family wedding', 'Approved', 2, w.monday - 7 + TIME '09:40', w.monday - 8 + TIME '20:10'),
    -- rejected: the trainee was still marked Absent that day
    (18, w.monday - 3, w.monday - 3, 'Trip with friends', 'Rejected', 2, w.monday - 5 + TIME '11:15', w.monday - 6 + TIME '21:00'),
    -- pending: in the future, waiting on the admin's dashboard
    (13, w.monday + 9, w.monday + 9, 'Embassy appointment for a visa', 'Pending', NULL, NULL, CURRENT_DATE - 1 + TIME '19:20'),
    (23, w.monday + 10, w.monday + 11, 'Surgery for my mother, I need to be with her', 'Pending', NULL, NULL, CURRENT_DATE + TIME '08:05')
) AS r(TraineeID, StartDate, EndDate, Reason, Status, ReviewedBy, ReviewedAt, CreatedAt);


-- one attendance day per weekday in the last two weeks (today is not taken yet), holidays skipped
-- Wednesdays are remote for the whole class, Ahmad (6) takes the sheet on Fridays and Rim (3) on the other days
INSERT INTO AttendanceDays (CohortID, AttendanceDate, Mode, TakenBy, CreatedAt)
SELECT
    4,
    d::date,
    CASE WHEN EXTRACT(ISODOW FROM d) = 3 THEN 'Remote' ELSE 'Onsite' END::attendance_mode,
    CASE WHEN EXTRACT(ISODOW FROM d) = 5 THEN 6 ELSE 3 END,
    d::date + TIME '09:30'
FROM generate_series(CURRENT_DATE - 14, CURRENT_DATE - 1, INTERVAL '1 day') AS d
WHERE EXTRACT(ISODOW FROM d) <= 5
  AND NOT EXISTS (SELECT 1 FROM Holidays h WHERE h.HolidayDate = d::date);


-- one record per trainee per day, for every trainee in training in cohort 4
-- most are Present; the % (remainder) math spreads a few Late and Absent days in a fixed way,
-- so every db:reset gives the same data. Bilal (24) misses many days to show the low attendance warning
INSERT INTO AttendanceRecords (AttendanceDayID, TraineeID, Status, ArrivalTime, UpdatedAt)
SELECT
    s.AttendanceDayID,
    s.TraineeID,
    s.Status::attendance_status,
    CASE WHEN s.Status = 'Late' THEN TIME '09:10' + (s.TraineeID % 4) * INTERVAL '10 minutes' END,
    s.AttendanceDate + TIME '09:30'
FROM (
    SELECT
        ad.AttendanceDayID,
        ad.AttendanceDate,
        e.TraineeID,
        CASE
            WHEN EXISTS (
                SELECT 1 FROM AbsenceRequests ar
                WHERE ar.TraineeID = e.TraineeID
                  AND ar.Status = 'Approved'
                  AND ad.AttendanceDate BETWEEN ar.StartDate AND ar.EndDate
            ) THEN 'Excused'
            WHEN EXISTS (
                SELECT 1 FROM AbsenceRequests ar
                WHERE ar.TraineeID = e.TraineeID
                  AND ar.Status = 'Rejected'
                  AND ad.AttendanceDate BETWEEN ar.StartDate AND ar.EndDate
            ) THEN 'Absent'
            WHEN e.TraineeID = 24 AND EXTRACT(DAY FROM ad.AttendanceDate)::int % 3 <> 0 THEN 'Absent'
            WHEN (e.TraineeID * 7 + EXTRACT(DOY FROM ad.AttendanceDate)::int) % 23 = 0 THEN 'Absent'
            WHEN (e.TraineeID * 5 + EXTRACT(DOY FROM ad.AttendanceDate)::int) % 11 = 0 THEN 'Late'
            ELSE 'Present'
        END AS Status
    FROM AttendanceDays ad
    JOIN Enrollments e ON e.CohortID = ad.CohortID AND e.Status = 'InTraining'
) AS s;


-- the admin corrected one sheet after the day: the trainee showed a doctor's note
-- (UpdatedBy is set only for corrections, and the change goes to the audit log)
UPDATE AttendanceRecords
SET Status = 'Excused', ArrivalTime = NULL, UpdatedBy = 2, UpdatedAt = CURRENT_TIMESTAMP - INTERVAL '1 day'
WHERE TraineeID = 24
  AND AttendanceDayID = (
      SELECT MIN(ar.AttendanceDayID)
      FROM AttendanceRecords ar
      WHERE ar.TraineeID = 24 AND ar.Status = 'Absent'
  );

INSERT INTO AuditLogs (UserID, Action, Entity, EntityID, Details, CreatedAt)
SELECT
    2,
    'attendance.correct',
    'AttendanceRecords',
    ar.AttendanceDayID,
    jsonb_build_object('traineeId', ar.TraineeID, 'from', 'Absent', 'to', 'Excused', 'reason', 'Doctor''s note'),
    ar.UpdatedAt
FROM AttendanceRecords ar
WHERE ar.UpdatedBy = 2;
