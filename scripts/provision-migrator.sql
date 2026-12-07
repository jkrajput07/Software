\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE devvault_migrator LOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
SET LOCAL password_encryption = 'scram-sha-256';
\password devvault_migrator
GRANT devvault_test_owner, devvault_owner TO devvault_migrator;
GRANT CONNECT ON DATABASE devvault_test, devvault TO devvault_migrator;
COMMIT;
