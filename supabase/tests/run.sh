#!/bin/sh
# Runs the database checks on a throwaway local Postgres database.
# Usage: PGHOST=/tmp PGPORT=5544 PGUSER=postgres sh supabase/tests/run.sh
# Each migration's checks run right after it, so 0002 is also tested as an
# upgrade of a database that already holds 0001 data.
set -e
cd "$(dirname "$0")/.."
psql -q -v ON_ERROR_STOP=1 -c "drop database if exists slotted_test" -c "create database slotted_test"
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f tests/00_supabase_stub.sql
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f migrations/0001_init.sql
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f tests/10_rules.sql
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f migrations/0002_managed.sql
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f tests/20_managed.sql
