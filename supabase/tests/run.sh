#!/bin/sh
# Runs the database checks on a throwaway local Postgres database.
# Usage: PGHOST=/tmp PGPORT=5544 PGUSER=postgres sh supabase/tests/run.sh
set -e
cd "$(dirname "$0")/.."
psql -q -v ON_ERROR_STOP=1 -c "drop database if exists slotted_test" -c "create database slotted_test"
psql -q -v ON_ERROR_STOP=1 -d slotted_test -f tests/00_supabase_stub.sql
for f in migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d slotted_test -f "$f"; done
for f in tests/[1-9]*.sql; do psql -q -v ON_ERROR_STOP=1 -d slotted_test -f "$f"; done
