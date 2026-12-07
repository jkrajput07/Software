\set ON_ERROR_STOP on
-- Run interactively as a local cluster administrator. Refuse existing names.
SELECT pg_advisory_lock(826249301);
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_database WHERE datname IN ('devvault','devvault_test'))
 OR EXISTS (SELECT FROM pg_roles WHERE rolname IN ('devvault_app','devvault_test_app','devvault_owner','devvault_test_owner')) THEN
  RAISE EXCEPTION 'Reserved database or role already exists. Inspect before provisioning.';
 END IF;
END $$;
BEGIN;
CREATE ROLE devvault_owner NOLOGIN;
CREATE ROLE devvault_test_owner NOLOGIN;
CREATE ROLE devvault_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
CREATE ROLE devvault_test_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
SET password_encryption = 'scram-sha-256';
\password devvault_app
\password devvault_test_app
COMMIT;
CREATE DATABASE devvault OWNER devvault_owner TEMPLATE template0 ENCODING 'UTF8';
CREATE DATABASE devvault_test OWNER devvault_test_owner TEMPLATE template0 ENCODING 'UTF8';
REVOKE ALL ON DATABASE devvault FROM PUBLIC;
REVOKE ALL ON DATABASE devvault_test FROM PUBLIC;
GRANT CONNECT ON DATABASE devvault TO devvault_app;
GRANT CONNECT ON DATABASE devvault_test TO devvault_test_app;
\connect devvault
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA devvault AUTHORIZATION devvault_owner;
GRANT USAGE ON SCHEMA devvault TO devvault_app;
ALTER DEFAULT PRIVILEGES FOR ROLE devvault_owner IN SCHEMA devvault GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO devvault_app;
ALTER ROLE devvault_app IN DATABASE devvault SET search_path TO pg_catalog, devvault;
\connect devvault_test
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE SCHEMA devvault AUTHORIZATION devvault_test_owner;
GRANT USAGE ON SCHEMA devvault TO devvault_test_app;
ALTER DEFAULT PRIVILEGES FOR ROLE devvault_test_owner IN SCHEMA devvault GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO devvault_test_app;
ALTER ROLE devvault_test_app IN DATABASE devvault_test SET search_path TO pg_catalog, devvault;
