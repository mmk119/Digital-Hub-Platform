-- Digital-Hub Platform
-- companies, hiring requests, matches and placements
-- run 002_cohorts.sql first
--
-- the companies are made up for the demo
-- Mona Yehia (9) is the employment officer, Rim Al Mahmoud (3) is the lead trainer who matches


-- CompanyID 1 to 8
INSERT INTO Companies (CompanyName, Description, Field, Location, ContactName, ContactRole, ContactPhone, ContactEmail, CreatedBy) VALUES
('Cedar Code Studio', 'Builds web and mobile apps for local businesses.', 'Software house', 'Beirut',
    'Nadim Saab', 'CTO', '+961 1 300 100', 'nadim@cedarcode.test', 9),
('Tyre Tech Labs', 'Makes booking and records software for clinics.', 'Health tech', 'Tyre',
    'Hala Kassab', 'Engineering manager', '+961 7 300 200', 'hala@tyretech.test', 9),
('Phoenician Pay', 'Online payments and wallets for shops.', 'Fintech', 'Beirut',
    'George Matar', 'Head of engineering', '+961 1 300 300', 'george@phoenicianpay.test', 9),
('Saida Logistics Systems', 'Tracking software for trucks and warehouses.', 'Logistics', 'Saida',
    'Rami Bizri', 'HR manager', '+961 7 300 400', 'rami@saidalogistics.test', 9),
('Byblos Digital Agency', 'Websites and digital marketing for brands.', 'Digital agency', 'Jbeil',
    'Carla Abi Nader', 'Creative director', '+961 9 300 500', 'carla@byblosdigital.test', 9),
('Olive Cloud', 'Cloud hosting and DevOps services.', 'Cloud services', 'Remote',
    'Tony Gharib', 'Team lead', '+961 3 300 600', 'tony@olivecloud.test', 9),
('NextStep EdTech', 'An online learning platform for schools.', 'Education', 'Beirut',
    'Lara Hamadeh', 'Product manager', '+961 1 300 700', 'lara@nextstep.test', 9),
('Bekaa AgriTech', 'Sensors and dashboards for farms.', 'Agriculture tech', 'Zahle',
    'Elie Ghosn', 'Founder', '+961 8 300 800', 'elie@bekaaagri.test', 9);


-- HiringRequestID 1 to 6
-- 1 to 3 are closed (past cohorts), 4 was sent and waits for answers,
-- 5 has AI suggestions the lead is still reviewing, 6 is new with no matches yet
INSERT INTO HiringRequests (CompanyID, RoleTitle, DevelopersNeeded, Deadline, JdFilePath, JdText, Status, CreatedBy, CreatedAt) VALUES
(1, 'Junior full stack developer', 2, '2026-01-05', 'uploads/jds/1.pdf',
    'Junior full stack developer. React, Node.js, Express and PostgreSQL. Team work and Git.',
    'Closed', 9, '2025-12-10 10:00'),
(3, 'Junior backend developer', 2, '2026-06-10', 'uploads/jds/2.pdf',
    'Junior backend developer. Node.js, Express, PostgreSQL, REST APIs and JWT.',
    'Closed', 9, '2026-05-20 10:00'),
(6, 'Junior backend and DevOps developer', 1, '2026-10-05', 'uploads/jds/3.pdf',
    'Junior backend developer who likes DevOps. Node.js, Docker, Linux and AWS.',
    'Closed', 9, '2026-09-22 10:00'),
(2, 'Junior React developer', 3, CURRENT_DATE + 20, 'uploads/jds/4.pdf',
    'Junior React developer for a clinic booking app. React, JavaScript, CSS and REST APIs.',
    'Sent', 9, CURRENT_TIMESTAMP - INTERVAL '10 days'),
(7, 'Full stack trainee developer', 2, CURRENT_DATE + 30, 'uploads/jds/5.pdf',
    'Full stack trainee for a learning platform. React, Node.js, PostgreSQL. Python is a plus.',
    'Matching', 9, CURRENT_TIMESTAMP - INTERVAL '2 days'),
(5, 'Frontend developer', 1, CURRENT_DATE + 25, 'uploads/jds/6.pdf',
    'Frontend developer for client websites. HTML, CSS, JavaScript, React and Figma.',
    'Open', 9, CURRENT_TIMESTAMP - INTERVAL '1 day');


-- matches, MatchID 1 to 18 in this order
-- the AI ranks by our rules: never matched first, then the skills fit with the JD, then attendance and grades
INSERT INTO Matches (HiringRequestID, TraineeID, Source, AiScore, AiReason, AddedBy, Status, SentAt, AnsweredAt, CreatedAt) VALUES
-- request 1, cohort 1 (before the AI feature, so the lead matched by hand)
(1, 44, 'Lead', NULL, NULL, 3, 'Accepted', '2025-12-15 12:00', '2026-01-05 09:00', '2025-12-12 10:00'),      -- 1 Ziad
(1, 45, 'Lead', NULL, NULL, 3, 'Accepted', '2025-12-15 12:00', '2026-01-05 09:00', '2025-12-12 10:00'),      -- 2 Salma
(1, 46, 'Lead', NULL, NULL, 3, 'NotAccepted', '2025-12-15 12:00', '2026-01-05 09:00', '2025-12-12 10:00'),   -- 3 Majd
-- request 2, cohort 2
(2, 37, 'Lead', NULL, NULL, 3, 'Accepted', '2026-05-25 12:00', '2026-06-08 09:00', '2026-05-22 10:00'),      -- 4 Karim
(2, 38, 'Lead', NULL, NULL, 3, 'NotAccepted', '2026-05-25 12:00', '2026-06-08 09:00', '2026-05-22 10:00'),   -- 5 Lama
(2, 39, 'Lead', NULL, NULL, 3, 'Accepted', '2026-05-25 12:00', '2026-06-08 09:00', '2026-05-22 10:00'),      -- 6 Wael
(2, 40, 'Lead', NULL, NULL, 3, 'NotAccepted', '2026-05-25 12:00', '2026-06-08 09:00', '2026-05-22 10:00'),   -- 7 Farah
-- request 3, cohort 3 (with the AI)
(3, 30, 'AI', 91, 'Never matched. Node.js, Docker and AWS fit the JD. Attendance 97%.', 3, 'Accepted', '2026-09-25 12:00', '2026-10-10 09:00', '2026-09-23 10:00'),        -- 8 Fadi
(3, 34, 'AI', 84, 'Never matched. Strong Node.js and PostgreSQL, no Docker yet.', 3, 'NotAccepted', '2026-09-25 12:00', '2026-10-10 09:00', '2026-09-23 10:00'),         -- 9 Samer
(3, 28, 'AI', 78, 'Never matched. Docker and TypeScript fit, less backend work.', 3, 'NotAccepted', '2026-09-25 12:00', '2026-10-10 09:00', '2026-09-23 10:00'),         -- 10 Ahmad Sweidan
-- request 4, sent to Tyre Tech Labs, waiting for the answers
(4, 31, 'AI', 93, 'Never matched. React and Next.js fit the JD well. Attendance 98%.', 3, 'Sent', CURRENT_TIMESTAMP - INTERVAL '8 days', NULL, CURRENT_TIMESTAMP - INTERVAL '9 days'),   -- 11 Rasha
(4, 35, 'AI', 88, 'Never matched. React and Figma, top grades in frontend work.', 3, 'Sent', CURRENT_TIMESTAMP - INTERVAL '8 days', NULL, CURRENT_TIMESTAMP - INTERVAL '9 days'),           -- 12 Aya
(4, 29, 'AI', 86, 'Never matched. React and Tailwind fit the JD.', 3, 'Sent', CURRENT_TIMESTAMP - INTERVAL '8 days', NULL, CURRENT_TIMESTAMP - INTERVAL '9 days'),                          -- 13 Layal
(4, 48, 'AI', 74, 'Never matched. React fits, but no recent projects.', 3, 'Removed', NULL, NULL, CURRENT_TIMESTAMP - INTERVAL '9 days'),                                               -- 14 Nader, removed by the lead
(4, 36, 'Lead', NULL, NULL, 3, 'Sent', CURRENT_TIMESTAMP - INTERVAL '8 days', NULL, CURRENT_TIMESTAMP - INTERVAL '8 days'),                                                               -- 15 Hadi, added by hand
-- request 5, AI suggestions the lead hasn't sent yet
(5, 32, 'AI', 89, 'Never matched. React, Node.js and PostgreSQL match the JD.', 3, 'Suggested', NULL, NULL, CURRENT_TIMESTAMP - INTERVAL '1 day'),                  -- 16 Mahmoud
(5, 49, 'AI', 82, 'Never matched. Full stack with Python, which the JD likes.', 3, 'Suggested', NULL, NULL, CURRENT_TIMESTAMP - INTERVAL '1 day'),                  -- 17 Dima
(5, 28, 'AI', 70, 'Matched once before. Good full stack fit, lower priority.', 3, 'Suggested', NULL, NULL, CURRENT_TIMESTAMP - INTERVAL '1 day');                    -- 18 Ahmad Sweidan


-- an accepted match becomes a placement
-- the paid period is the first two months, it is worked out from StartDate when we read
INSERT INTO Placements (MatchID, StartDate, EndDate, Outcome) VALUES
(1, '2026-01-12', '2026-07-10', 'Kept'),        -- Ziad: kept by Cedar Code Studio after the internship
(2, '2026-01-12', '2026-03-12', 'NotKept'),     -- Salma: not kept after the paid period
(4, '2026-06-15', '2026-12-11', 'Kept'),        -- Karim: kept by Phoenician Pay
(6, '2026-06-15', '2026-09-01', 'Left'),        -- Wael: left for another job
(8, '2026-10-19', NULL, 'InInternship');        -- Fadi: at Olive Cloud now
