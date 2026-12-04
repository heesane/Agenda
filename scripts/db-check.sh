#!/usr/bin/env bash
# 로컬 Postgres(Homebrew postgresql@17)로 db/ 스크립트를 임시 클러스터에 두 번 적용하고 RLS 검사를 돌린다.
# Supabase 없이 SQL 문법·멱등성·권한만 확인하는 용도다. pg_cron/pg_net/Vault 일정이 필요한 00, 05, 06 은 건너뛴다.
set -euo pipefail
export LC_ALL=C LANG=C
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@17/bin}
ROOT=$(cd "$(dirname "$0")/.." && pwd)
TMP=$(mktemp -d)
PORT=${PORT:-55433}
trap '"$PGBIN/pg_ctl" -D "$TMP/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
"$PGBIN/initdb" -D "$TMP/data" -U postgres --auth=trust >/dev/null
"$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k '' -c listen_addresses=127.0.0.1" -l "$TMP/log" start >/dev/null
sleep 2
P=("$PGBIN/psql" -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${P[@]}" -f "$ROOT/db/check/supabase-stubs.sql"
for pass in 1 2; do
  for f in "$ROOT"/db/0[1-47-9]-*.sql "$ROOT"/db/1[0-9]-*.sql; do "${P[@]}" -f "$f" 2>/dev/null; done
  echo "pass $pass OK"
done
"${P[@]}" -f "$ROOT/db/check/rls-assert.sql"
"${P[@]}" -f "$ROOT/db/check/trip-rls-assert.sql"
"${P[@]}" -f "$ROOT/db/check/chat-session-assert.sql"
