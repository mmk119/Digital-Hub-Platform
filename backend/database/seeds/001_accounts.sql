-- Digital-Hub Platform
-- users and settings
-- every account has the password Password123! (we only store its bcrypt hash, cost 12 like the app)
-- the emails use .test, a domain that can never belong to a real person


-- staff (UserID 1 to 9)
INSERT INTO Users (FullName, Email, Role, PasswordHash) VALUES
('Joseph Atallah', 'joseph.atallah@digitalhub.test', 'Director', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- director
('Razan Aata', 'razan.aata@digitalhub.test', 'Admin', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- admin
('Rim Al Mahmoud', 'rim.almahmoud@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- lead full stack trainer
('Mohammad Dawi', 'mohammad.dawi@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- full stack instructor
('Yehya Kassem', 'yehya.kassem@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- mobile development instructor
('Ahmad Khalaf', 'ahmad.khalaf@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- full stack assistant trainer
('Shaghig Parseghian', 'shaghig.parseghian@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- English trainer
('Shaghaph Qadrieyh', 'shaghaph.qadrieyh@digitalhub.test', 'Trainer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- English trainer
('Mona Yehia', 'mona.yehia@digitalhub.test', 'EmploymentOfficer', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK');   -- employment officer


-- 40 trainees: cohort 4 is UserID 10 to 27, cohort 3 is 28 to 36,
-- cohort 2 is 37 to 43, cohort 1 is 44 to 49
INSERT INTO Users (FullName, Email, Role, PasswordHash) VALUES
-- cohort 4
('Mohammad Kassem', 'mohammad.kassem@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 10
('Abdalaziz Hweidi', 'abdalaziz.hweidi@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 11
('Jeneen Abou Laila', 'jeneen.aboulaila@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 12
('Lina Haddad', 'lina.haddad@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 13
('Omar Saleh', 'omar.saleh@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 14
('Rania Khalil', 'rania.khalil@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 15
('Yousef Darwish', 'yousef.darwish@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 16
('Sara Mansour', 'sara.mansour@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 17
('Khaled Nasser', 'khaled.nasser@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 18
('Hiba Shaker', 'hiba.shaker@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 19
('Ali Jaber', 'ali.jaber@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 20
('Nour Awad', 'nour.awad@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 21
('Tarek Hamdan', 'tarek.hamdan@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 22
('Dana Fares', 'dana.fares@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 23
('Bilal Odeh', 'bilal.odeh@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 24
('Maya Salem', 'maya.salem@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 25
('Hassan Zaher', 'hassan.zaher@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 26
('Reem Abboud', 'reem.abboud@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 27
-- cohort 3
('Ahmad Sweidan', 'ahmad.sweidan@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 28
('Layal Kanaan', 'layal.kanaan@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 29
('Fadi Issa', 'fadi.issa@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 30
('Rasha Hijazi', 'rasha.hijazi@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 31
('Mahmoud Shibli', 'mahmoud.shibli@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 32
('Yara Daher', 'yara.daher@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 33
('Samer Khoury', 'samer.khoury@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 34
('Aya Mustafa', 'aya.mustafa@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 35
('Hadi Barakat', 'hadi.barakat@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 36
-- cohort 2
('Karim Aoun', 'karim.aoun@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 37
('Lama Habib', 'lama.habib@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 38
('Wael Tannous', 'wael.tannous@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 39
('Farah Bitar', 'farah.bitar@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 40
('Jad Rizk', 'jad.rizk@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 41
('Mira Sabbagh', 'mira.sabbagh@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 42
('Iyad Mansi', 'iyad.mansi@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 43
-- cohort 1
('Ziad Hamoud', 'ziad.hamoud@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 44
('Salma Najjar', 'salma.najjar@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 45
('Majd Sleiman', 'majd.sleiman@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 46
('Ruba Halabi', 'ruba.halabi@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 47
('Nader Ghanem', 'nader.ghanem@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK'),   -- 48
('Dima Kabbani', 'dima.kabbani@digitalhub.test', 'Trainee', '$2b$12$iqd5BLCvG1NfaXfu75Mgd.ezvzcRNc2sV8eSRASO/.OIiL94Au/hK');   -- 49


-- one trainee from cohort 2 dropped out, the account is deactivated but stays for the history
UPDATE Users SET IsActive = FALSE WHERE Email = 'iyad.mansi@digitalhub.test';


-- settings the director controls
INSERT INTO Settings (SettingKey, SettingValue, UpdatedBy) VALUES
('min_attendance_rate', '80', 1);   -- below 80% the trainee gets a warning
