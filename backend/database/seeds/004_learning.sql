-- Digital-Hub Platform
-- assignments, results, project teams and members for cohort 4
-- run 002_cohorts.sql first


-- AssignmentID 1 to 7, the work given on Google Classroom
-- 3 Rim, 4 Mohammad Dawi (full stack), 7 Shaghig, 8 Shaghaph (English)
INSERT INTO Assignments (CohortID, TrackID, Title, Type, GivenDate, DueDate, MaxGrade, ClassroomUrl, CreatedBy) VALUES
(4, 1, 'Blinqpay landing page from Figma', 'Assignment', '2026-10-20', '2026-10-24', 100, 'https://classroom.google.com/c/dh-cohort4/a/1', 4),
(4, 1, 'Point of sale system in vanilla JavaScript', 'Assignment', '2026-10-27', '2026-11-06', 100, 'https://classroom.google.com/c/dh-cohort4/a/2', 3),
(4, 3, 'Write a cover letter', 'Assignment', '2026-11-05', '2026-11-12', 20, 'https://classroom.google.com/c/dh-cohort4/a/3', 7),
(4, 1, 'Hospital database design in SQL', 'Project', '2026-11-10', '2026-11-24', 100, 'https://classroom.google.com/c/dh-cohort4/a/4', 3),
(4, 1, 'REST API for the hospital with Express', 'Project', '2026-11-25', '2026-12-09', 100, 'https://classroom.google.com/c/dh-cohort4/a/5', 4),
(4, 3, 'Record a one minute elevator pitch', 'Assignment', '2026-12-01', '2026-12-08', 20, 'https://classroom.google.com/c/dh-cohort4/a/6', 8),
(4, 1, 'PERN stack team project', 'Project', '2026-12-10', '2027-02-05', 100, 'https://classroom.google.com/c/dh-cohort4/a/7', 3);


-- one result per trainee for assignments 1 to 6 (the PERN project is still running)
-- the % math gives each trainee a fixed mix of grades, late work and a few missing submissions:
--   not submitted: SubmittedAt is empty and the grade is 0
--   late: submitted the day after the due date (late is worked out when we read, it is not saved)
--   grade: between 60% and 100% of MaxGrade
-- 1 to 4 are Confirmed by the lead of their track (Rim 3 or Shaghig 7),
-- 5 and 6 are still Draft: the assistant (6) or Shaghaph (8) graded them, nobody confirmed yet
INSERT INTO AssignmentResults (AssignmentID, TraineeID, SubmittedAt, Grade, Comment, Status, GradedBy, ConfirmedBy)
SELECT
    a.AssignmentID,
    e.TraineeID,
    CASE
        WHEN (e.TraineeID + a.AssignmentID * 3) % 17 = 0 THEN NULL
        WHEN (e.TraineeID * 2 + a.AssignmentID) % 9 = 0 THEN a.DueDate + 1 + TIME '11:00'
        ELSE a.DueDate - (e.TraineeID % 3) + TIME '20:00'
    END,
    CASE
        WHEN (e.TraineeID + a.AssignmentID * 3) % 17 = 0 THEN 0
        ELSE ROUND(a.MaxGrade * (0.60 + ((e.TraineeID * 13 + a.AssignmentID * 7) % 41) / 100.0), 2)
    END,
    CASE
        WHEN (e.TraineeID + a.AssignmentID * 3) % 17 = 0
            THEN 'Not submitted. Talk to your trainer about a late submission.'
        ELSE (ARRAY[
            'Clean work, well done.',
            'Good job. Next time add short comments on the tricky parts.',
            'Works well. Watch the names of your variables.',
            'Good effort. Test the edge cases before you submit.',
            'Very clear and organized.'
        ])[1 + (e.TraineeID + a.AssignmentID) % 5]
    END,
    CASE WHEN a.AssignmentID <= 4 THEN 'Confirmed' ELSE 'Draft' END::grade_status,
    CASE WHEN a.TrackID = 3 THEN 8 ELSE 6 END,
    CASE
        WHEN a.AssignmentID > 4 THEN NULL
        WHEN a.TrackID = 3 THEN 7
        ELSE 3
    END
FROM Assignments a
JOIN Enrollments e ON e.CohortID = a.CohortID AND e.Status = 'InTraining'
WHERE a.AssignmentID <= 6;


-- teams of 3 for the hospital database project (4), reviewed by Rim at the end (TeamID 1 to 6)
INSERT INTO Teams (AssignmentID, TeamName, ReviewComment, ReviewedBy, ReviewedAt) VALUES
(4, 'Team A', 'Strong design, every rule is protected by a constraint.', 3, '2026-11-26 10:00'),
(4, 'Team B', 'Good tables. Add indexes on the columns you search by.', 3, '2026-11-26 10:30'),
(4, 'Team C', 'Clear ERD and realistic sample data.', 3, '2026-11-26 11:00'),
(4, 'Team D', 'Good work. Two tables repeat the same data, normalize them.', 3, '2026-11-26 11:30'),
(4, 'Team E', 'Nice queries. Name your CHECK constraints.', 3, '2026-11-26 12:00'),
(4, 'Team F', 'Solid project, the presentation was very clear.', 3, '2026-11-26 12:30');

-- teams for the PERN project (7), not reviewed yet (TeamID 7 to 12)
INSERT INTO Teams (AssignmentID, TeamName) VALUES
(7, 'Digital-Hub Platform'),
(7, 'Clinic Queue'),
(7, 'Campus Market'),
(7, 'Book Swap'),
(7, 'Gym Pass'),
(7, 'Event Hall');


INSERT INTO TeamMembers (TeamID, TraineeID) VALUES
-- hospital project
(1, 10), (1, 13), (1, 16),
(2, 11), (2, 14), (2, 17),
(3, 12), (3, 15), (3, 18),
(4, 19), (4, 22), (4, 25),
(5, 20), (5, 23), (5, 26),
(6, 21), (6, 24), (6, 27),
-- PERN project: our own team is Mohammad (10), Abdalaziz (11) and Jeneen (12)
(7, 10), (7, 11), (7, 12),
(8, 13), (8, 14), (8, 15),
(9, 16), (9, 21), (9, 26),
(10, 17), (10, 18), (10, 19),
(11, 20), (11, 22), (11, 23),
(12, 24), (12, 25), (12, 27);
