-- Digital-Hub Platform
-- cohorts, tracks, staff assignments, trainee profiles and enrollments
-- run 001_accounts.sql first


-- TrackID 1 to 4: the first two are cohort tracks, the last two are subjects every cohort takes
INSERT INTO Tracks (TrackName, IsCohortTrack) VALUES
('Full stack', TRUE),           -- 1
('Mobile development', TRUE),   -- 2
('English', FALSE),             -- 3
('Life skills', FALSE);         -- 4


-- CohortID 1 to 5 (the same as the cohort number)
-- cohort 5 is Upcoming and still empty: trainees are added once they are accepted
-- every cohort so far is Full stack (TrackID 1)
INSERT INTO Cohorts (CohortNumber, TrackID, StartDate, EndDate, Status) VALUES
(1, 1, '2025-09-01', '2025-12-31', 'Closed'),
(2, 1, '2026-01-12', '2026-05-08', 'Closed'),
(3, 1, '2026-05-18', '2026-09-18', 'Closed'),
(4, 1, '2026-10-15', '2027-02-12', 'InTraining'),
(5, 1, '2027-03-15', '2027-07-16', 'Upcoming');


-- who teaches what
-- 3 Rim (lead), 4 Mohammad Dawi, 5 Yehya, 6 Ahmad (assistant), 7 Shaghig, 8 Shaghaph
INSERT INTO CohortStaff (CohortID, TrackID, UserID, Position) VALUES
(1, 1, 3, 'Lead'),
(1, 3, 7, 'Lead'),
(2, 1, 3, 'Lead'),
(2, 3, 7, 'Lead'),
(3, 1, 3, 'Lead'),
(3, 1, 4, 'Instructor'),
(3, 1, 6, 'Assistant'),
(3, 2, 5, 'Instructor'),
(3, 3, 7, 'Lead'),
(3, 3, 8, 'Instructor'),
(4, 1, 3, 'Lead'),
(4, 1, 4, 'Instructor'),
(4, 1, 6, 'Assistant'),
(4, 2, 5, 'Instructor'),
(4, 3, 7, 'Lead'),
(4, 3, 8, 'Instructor'),
(5, 1, 3, 'Lead');   -- cohort 5 already has its lead trainer


-- one profile per trainee: what the CV view and the AI matching read
-- CvFilePath is NULL: no real PDF exists for seed people, so the page shows "no CV" until they upload one.
-- CvText is filled, so AI matching works without any upload.
INSERT INTO TraineeProfiles (UserID, Phone, GitHubUrl, Bio, Skills, CvFilePath, CvText) VALUES
(10, '+961 70 100 200', 'https://github.com/mmk119', 'Junior backend developer from cohort 4 of The Digital Hub.',
  'Node.js, Express, TypeScript, PostgreSQL, React, Python, Laravel, Docker, OpenAI API',
  NULL, 'Mohammad Kassem. Junior backend developer. Skills: Node.js, Express, TypeScript, PostgreSQL, React, Python, Laravel, Docker, OpenAI API. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(11, '+961 70 101 207', 'https://github.com/abdalazizhweidi', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Tailwind',
  NULL, 'Abdalaziz Hweidi. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Tailwind. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(12, '+961 70 102 214', 'https://github.com/jeneenaboulaila', 'Junior frontend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Figma, Tailwind',
  NULL, 'Jeneen Abou Laila. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Figma, Tailwind. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(13, '+961 70 103 221', 'https://github.com/linahaddad', 'Junior frontend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Figma',
  NULL, 'Lina Haddad. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Figma. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(14, '+961 70 104 228', 'https://github.com/omarsaleh', 'Junior backend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Docker',
  NULL, 'Omar Saleh. Junior backend developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Docker. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(15, '+961 70 105 235', 'https://github.com/raniakhalil', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript',
  NULL, 'Rania Khalil. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(16, '+961 70 106 242', 'https://github.com/yousefdarwish', 'Junior mobile developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React Native, Firebase',
  NULL, 'Yousef Darwish. Junior mobile developer. Skills: HTML, CSS, JavaScript, React Native, Firebase. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(17, '+961 70 107 249', 'https://github.com/saramansour', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python',
  NULL, 'Sara Mansour. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(18, '+961 70 108 256', 'https://github.com/khalednasser', 'Junior frontend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js',
  NULL, 'Khaled Nasser. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Node.js. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(19, '+961 70 109 263', 'https://github.com/hibashaker', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Jest',
  NULL, 'Hiba Shaker. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Jest. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(20, '+961 70 110 270', 'https://github.com/alijaber', 'Junior backend developer from cohort 4 of The Digital Hub.',
  'JavaScript, Node.js, Express, PostgreSQL, MongoDB',
  NULL, 'Ali Jaber. Junior backend developer. Skills: JavaScript, Node.js, Express, PostgreSQL, MongoDB. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(21, '+961 70 111 277', 'https://github.com/nourawad', 'Junior mobile developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React Native, Expo',
  NULL, 'Nour Awad. Junior mobile developer. Skills: HTML, CSS, JavaScript, React Native, Expo. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(22, '+961 70 112 284', 'https://github.com/tarekhamdan', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, PHP',
  NULL, 'Tarek Hamdan. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, PHP. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(23, '+961 70 113 291', 'https://github.com/danafares', 'Junior frontend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Tailwind, Figma',
  NULL, 'Dana Fares. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Tailwind, Figma. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(24, '+961 70 114 298', 'https://github.com/bilalodeh', 'Junior frontend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React',
  NULL, 'Bilal Odeh. Junior frontend developer. Skills: HTML, CSS, JavaScript, React. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(25, '+961 70 115 305', 'https://github.com/mayasalem', 'Junior full stack developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Docker',
  NULL, 'Maya Salem. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Docker. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(26, '+961 70 116 312', 'https://github.com/hassanzaher', 'Junior mobile developer from cohort 4 of The Digital Hub.',
  'JavaScript, React Native, Node.js, Firebase',
  NULL, 'Hassan Zaher. Junior mobile developer. Skills: JavaScript, React Native, Node.js, Firebase. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(27, '+961 70 117 319', 'https://github.com/reemabboud', 'Junior backend developer from cohort 4 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python, Django',
  NULL, 'Reem Abboud. Junior backend developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python, Django. Projects at The Digital Hub: a POS system in JavaScript, a landing page from Figma, a hospital database and REST API. English: good.'),
(28, '+961 70 118 326', 'https://github.com/ahmadsweidan', 'Junior full stack developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Docker',
  NULL, 'Ahmad Sweidan. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript, Docker. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(29, '+961 70 119 333', 'https://github.com/layalkanaan', 'Junior frontend developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Tailwind',
  NULL, 'Layal Kanaan. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Tailwind. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(30, '+961 70 120 340', 'https://github.com/fadiissa', 'Junior backend developer from cohort 3 of The Digital Hub.',
  'JavaScript, Node.js, Express, PostgreSQL, Docker, AWS',
  NULL, 'Fadi Issa. Junior backend developer. Skills: JavaScript, Node.js, Express, PostgreSQL, Docker, AWS. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(31, '+961 70 121 347', 'https://github.com/rashahijazi', 'Junior frontend developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Next.js',
  NULL, 'Rasha Hijazi. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Next.js. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(32, '+961 70 122 354', 'https://github.com/mahmoudshibli', 'Junior full stack developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, MongoDB',
  NULL, 'Mahmoud Shibli. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, MongoDB. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(33, '+961 70 123 361', 'https://github.com/yaradaher', 'Junior mobile developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React Native, Firebase',
  NULL, 'Yara Daher. Junior mobile developer. Skills: HTML, CSS, JavaScript, React Native, Firebase. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(34, '+961 70 124 368', 'https://github.com/samerkhoury', 'Junior backend developer from cohort 3 of The Digital Hub.',
  'JavaScript, Node.js, Express, MySQL, PostgreSQL',
  NULL, 'Samer Khoury. Junior backend developer. Skills: JavaScript, Node.js, Express, MySQL, PostgreSQL. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(35, '+961 70 125 375', 'https://github.com/ayamustafa', 'Junior frontend developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Figma',
  NULL, 'Aya Mustafa. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Figma. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(36, '+961 70 126 382', 'https://github.com/hadibarakat', 'Junior full stack developer from cohort 3 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript',
  NULL, 'Hadi Barakat. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript. Projects at The Digital Hub: a booking system with React and Express, a PostgreSQL database for a library. English: good.'),
(37, '+961 70 127 389', 'https://github.com/karimaoun', 'Junior backend developer from cohort 2 of The Digital Hub.',
  'JavaScript, Node.js, Express, PostgreSQL, Redis',
  NULL, 'Karim Aoun. Junior backend developer. Skills: JavaScript, Node.js, Express, PostgreSQL, Redis. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(38, '+961 70 128 396', 'https://github.com/lamahabib', 'Junior frontend developer from cohort 2 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Sass',
  NULL, 'Lama Habib. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Sass. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(39, '+961 70 129 403', 'https://github.com/waeltannous', 'Junior full stack developer from cohort 2 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL',
  NULL, 'Wael Tannous. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(40, '+961 70 130 410', 'https://github.com/farahbitar', 'Junior full stack developer from cohort 2 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript',
  NULL, 'Farah Bitar. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, TypeScript. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(41, '+961 70 131 417', 'https://github.com/jadrizk', 'Junior frontend developer from cohort 2 of The Digital Hub.',
  'HTML, CSS, JavaScript, React',
  NULL, 'Jad Rizk. Junior frontend developer. Skills: HTML, CSS, JavaScript, React. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(42, '+961 70 132 424', 'https://github.com/mirasabbagh', 'Junior backend developer from cohort 2 of The Digital Hub.',
  'JavaScript, Node.js, Express, MongoDB',
  NULL, 'Mira Sabbagh. Junior backend developer. Skills: JavaScript, Node.js, Express, MongoDB. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(43, '+961 70 133 431', 'https://github.com/iyadmansi', 'Junior frontend developer from cohort 2 of The Digital Hub.',
  'HTML, CSS, JavaScript',
  NULL, 'Iyad Mansi. Junior frontend developer. Skills: HTML, CSS, JavaScript. Projects at The Digital Hub: an online store with React and Node.js, a REST API with JWT login. English: good.'),
(44, '+961 70 134 438', 'https://github.com/ziadhamoud', 'Junior full stack developer from cohort 1 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Docker',
  NULL, 'Ziad Hamoud. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Docker. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.'),
(45, '+961 70 135 445', 'https://github.com/salmanajjar', 'Junior frontend developer from cohort 1 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Figma',
  NULL, 'Salma Najjar. Junior frontend developer. Skills: HTML, CSS, JavaScript, React, Figma. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.'),
(46, '+961 70 136 452', 'https://github.com/majdsleiman', 'Junior backend developer from cohort 1 of The Digital Hub.',
  'JavaScript, Node.js, Express, PostgreSQL',
  NULL, 'Majd Sleiman. Junior backend developer. Skills: JavaScript, Node.js, Express, PostgreSQL. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.'),
(47, '+961 70 137 459', 'https://github.com/rubahalabi', 'Junior full stack developer from cohort 1 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL',
  NULL, 'Ruba Halabi. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.'),
(48, '+961 70 138 466', 'https://github.com/naderghanem', 'Junior frontend developer from cohort 1 of The Digital Hub.',
  'HTML, CSS, JavaScript, React',
  NULL, 'Nader Ghanem. Junior frontend developer. Skills: HTML, CSS, JavaScript, React. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.'),
(49, '+961 70 139 473', 'https://github.com/dimakabbani', 'Junior full stack developer from cohort 1 of The Digital Hub.',
  'HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python',
  NULL, 'Dima Kabbani. Junior full stack developer. Skills: HTML, CSS, JavaScript, React, Node.js, Express, PostgreSQL, Python. Projects at The Digital Hub: a task manager with React and Express, a portfolio website. English: good.');

-- LinkedIn and portfolio links for a few trainees (made-up demo addresses)
UPDATE TraineeProfiles SET LinkedinUrl = 'https://www.linkedin.com/in/demo-lina-haddad',
  PortfolioUrl = 'https://lina-haddad.example.com' WHERE UserID = 13;
UPDATE TraineeProfiles SET LinkedinUrl = 'https://linkedin.com/in/demo-omar-saleh',
  PortfolioUrl = 'https://omar-saleh.example.com' WHERE UserID = 14;
UPDATE TraineeProfiles SET LinkedinUrl = 'https://www.linkedin.com/in/demo-rania-khalil',
  PortfolioUrl = 'https://rania-khalil.example.com' WHERE UserID = 15;


-- enrollments
-- cohort 1 to 3 graduated, cohort 4 is in training now
INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt) VALUES
(10, 4, 'InTraining', '2026-10-15', NULL),   -- Mohammad Kassem
(11, 4, 'InTraining', '2026-10-15', NULL),   -- Abdalaziz Hweidi
(12, 4, 'InTraining', '2026-10-15', NULL),   -- Jeneen Abou Laila
(13, 4, 'InTraining', '2026-10-15', NULL),   -- Lina Haddad
(14, 4, 'InTraining', '2026-10-15', NULL),   -- Omar Saleh
(15, 4, 'InTraining', '2026-10-15', NULL),   -- Rania Khalil
(16, 4, 'InTraining', '2026-10-15', NULL),   -- Yousef Darwish
(17, 4, 'InTraining', '2026-10-15', NULL),   -- Sara Mansour
(18, 4, 'InTraining', '2026-10-15', NULL),   -- Khaled Nasser
(19, 4, 'InTraining', '2026-10-15', NULL),   -- Hiba Shaker
(20, 4, 'InTraining', '2026-10-15', NULL),   -- Ali Jaber
(21, 4, 'InTraining', '2026-10-15', NULL),   -- Nour Awad
(22, 4, 'InTraining', '2026-10-15', NULL),   -- Tarek Hamdan
(23, 4, 'InTraining', '2026-10-15', NULL),   -- Dana Fares
(24, 4, 'InTraining', '2026-10-15', NULL),   -- Bilal Odeh
(25, 4, 'InTraining', '2026-10-15', NULL),   -- Maya Salem
(26, 4, 'InTraining', '2026-10-15', NULL),   -- Hassan Zaher
(27, 4, 'InTraining', '2026-10-15', NULL),   -- Reem Abboud
(28, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Ahmad Sweidan
(29, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Layal Kanaan
(30, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Fadi Issa
(31, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Rasha Hijazi
(32, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Mahmoud Shibli
(33, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Yara Daher
(34, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Samer Khoury
(35, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Aya Mustafa
(36, 3, 'Graduated', '2026-05-18', '2026-09-18'),   -- Hadi Barakat
(37, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Karim Aoun
(38, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Lama Habib
(39, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Wael Tannous
(40, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Farah Bitar
(41, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Jad Rizk
(42, 2, 'Graduated', '2026-01-12', '2026-05-08'),   -- Mira Sabbagh
(43, 2, 'Dropped', '2026-01-12', '2026-02-20'),   -- Iyad Mansi, left in February
(44, 1, 'Graduated', '2025-09-01', '2025-12-31'),   -- Ziad Hamoud
(45, 1, 'Graduated', '2025-09-01', '2025-12-31'),   -- Salma Najjar
(46, 1, 'Graduated', '2025-09-01', '2025-12-31'),   -- Majd Sleiman
(47, 1, 'Graduated', '2025-09-01', '2025-12-31'),   -- Ruba Halabi
(48, 1, 'Graduated', '2025-09-01', '2025-12-31'),   -- Nader Ghanem
(49, 1, 'Graduated', '2025-09-01', '2025-12-31');   -- Dima Kabbani


-- Mohammad Kassem was in cohort 3, left after a month for an internship, then rejoined cohort 4:
-- the old row stays as history, and the partial unique index allows it because it is not active
INSERT INTO Enrollments (TraineeID, CohortID, Status, JoinedAt, LeftAt) VALUES
(10, 3, 'Dropped', '2026-05-18', '2026-06-19');
