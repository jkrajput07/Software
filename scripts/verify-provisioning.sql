\set ON_ERROR_STOP on
BEGIN READ ONLY;
SELECT expected.name AS database_name, d.oid IS NOT NULL AS present,
       pg_get_userbyid(d.datdba) AS owner
FROM (VALUES ('devvault'), ('devvault_test')) AS expected(name)
LEFT JOIN pg_database d ON d.datname = expected.name
ORDER BY expected.name;
SELECT expected.name AS role_name, r.oid IS NOT NULL AS present,
       r.rolcanlogin, r.rolsuper, r.rolcreatedb, r.rolcreaterole, r.rolreplication
FROM (VALUES ('devvault_owner'), ('devvault_app'),
             ('devvault_test_owner'), ('devvault_test_app')) AS expected(name)
LEFT JOIN pg_roles r ON r.rolname = expected.name
ORDER BY expected.name;
COMMIT;
