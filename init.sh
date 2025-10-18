#!/usr/bin/env bash
set -euo pipefail
source .env

psql "postgres://$PGUSER:$PGPASSWORD@$PGHOST:$PGPORT/$PGDATABASE" -f ./database/001_init.sql

solana airdrop 1

anchor build
anchor deploy