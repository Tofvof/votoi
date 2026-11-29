\set ON_ERROR_STOP on
\getenv app_password VOTOI_APP_PASSWORD
\getenv migrator_password VOTOI_MIGRATOR_PASSWORD
SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'votoi') AS votoi_database_exists,
       EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'votoi_app') AS votoi_app_exists,
       EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'votoi_migrator') AS votoi_migrator_exists
\gset

\if :votoi_database_exists
  \if :votoi_app_exists
    \if :votoi_migrator_exists
      SELECT bool_and(
        rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole
        AND NOT rolreplication AND NOT rolbypassrls
      ) AS roles_have_expected_privileges
      FROM pg_roles WHERE rolname IN ('votoi_app', 'votoi_migrator') \gset
      \if :roles_have_expected_privileges
      SELECT pg_get_userbyid(datdba) = 'votoi_migrator' AS database_owned_by_migrator
      FROM pg_database WHERE datname = 'votoi' \gset
      \if :database_owned_by_migrator
        \connect -reuse-previous=on votoi
        SELECT EXISTS (
          SELECT 1
          FROM pg_class AS relation
          JOIN pg_namespace AS schema ON schema.oid = relation.relnamespace
          WHERE schema.nspname = 'public'
            AND relation.relkind IN ('r', 'p', 'v', 'm', 'S', 'f')
        ) AS public_schema_has_objects \gset
        \if :public_schema_has_objects
          \echo 'The existing votoi database contains objects; refusing to modify it.'
          \quit 3
        \endif
      \else
        \echo 'Database votoi is not owned by votoi_migrator; refusing to alter it.'
        \quit 3
      \endif
      \else
        \echo 'Existing VOTOI roles do not have the expected least-privilege attributes.'
        \quit 3
      \endif
    \else
      \echo 'Database votoi exists without the expected migrator role; refusing to alter it.'
      \quit 3
    \endif
  \else
    \echo 'Database votoi exists without the expected app role; refusing to alter it.'
    \quit 3
  \endif
\else
  \if :votoi_app_exists
    \echo 'Role votoi_app exists without database votoi; refusing to change or reuse it.'
    \quit 3
  \endif
  \if :votoi_migrator_exists
    \echo 'Role votoi_migrator exists without database votoi; refusing to change or reuse it.'
    \quit 3
  \endif

  SELECT format(
    'CREATE ROLE votoi_migrator LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
    :'migrator_password'
  ) \gexec

  SELECT format(
    'CREATE ROLE votoi_app LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS',
    :'app_password'
  ) \gexec

  CREATE DATABASE votoi OWNER votoi_migrator;
  \connect -reuse-previous=on votoi
\endif

REVOKE ALL ON DATABASE votoi FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE votoi TO votoi_migrator;
GRANT CONNECT ON DATABASE votoi TO votoi_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE, CREATE ON SCHEMA public TO votoi_migrator;
GRANT USAGE ON SCHEMA public TO votoi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO votoi_app;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO votoi_app;

ALTER DEFAULT PRIVILEGES FOR ROLE votoi_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO votoi_app;
ALTER DEFAULT PRIVILEGES FOR ROLE votoi_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO votoi_app;
ALTER DEFAULT PRIVILEGES FOR ROLE votoi_migrator IN SCHEMA public
  GRANT USAGE ON TYPES TO votoi_app;
