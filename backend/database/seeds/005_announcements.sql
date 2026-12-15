-- Digital-Hub Platform
-- announcements from the director (1) and the admin (2)
-- run 002_cohorts.sql first


INSERT INTO Announcements (AuthorID, Title, Body, Audience, CohortID, TrackID, IsPinned, PublishedAt) VALUES
(1, 'Welcome to the Digital-Hub Platform',
    'From today, attendance, absence requests and your placement status are all on this platform.',
    'All', NULL, NULL, FALSE, '2026-12-01 09:00'),

(2, 'Placement day is coming',
    'Partner companies will visit at the end of the training. Update your CV and your GitHub before then.',
    'Cohort', 4, NULL, TRUE, CURRENT_TIMESTAMP - INTERVAL '2 days'),

(2, 'Wednesdays are remote',
    'Every Wednesday the class works from home. Join the call at 9:00 and keep your camera on.',
    'Cohort', 4, NULL, FALSE, CURRENT_TIMESTAMP - INTERVAL '10 days'),

(2, 'Cover letter workshop',
    'Bring a draft of your cover letter to the English class on Tuesday.',
    'Track', 4, 3, FALSE, CURRENT_TIMESTAMP - INTERVAL '5 days'),

(2, 'Staff meeting on Thursday',
    'All trainers and the employment officer: staff meeting on Thursday at 15:00 in room 2.',
    'Staff', NULL, NULL, FALSE, CURRENT_TIMESTAMP - INTERVAL '1 day'),

(1, 'Cohort 5 applications are open',
    'Know someone who wants to learn full stack development? Applications for cohort 5 are open until February.',
    'All', NULL, NULL, FALSE, CURRENT_TIMESTAMP - INTERVAL '3 days');
