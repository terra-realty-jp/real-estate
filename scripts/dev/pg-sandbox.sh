#!/usr/bin/env bash
# 使い捨ての PostgreSQL で SQL を検証する（開発用）
#
#   bash scripts/dev/pg-sandbox.sh start                # 起動（Supabase と同じ anon / authenticated / service_role を作る）
#   bash scripts/dev/pg-sandbox.sh run  file.sql        # SQL を2回実行（冪等性の確認）
#   bash scripts/dev/pg-sandbox.sh psql                 # 対話的に入る（-c "..." も渡せる）
#   bash scripts/dev/pg-sandbox.sh stop
#
# Postgres 16（/usr/lib/postgresql/16/bin）がある環境用。本番の Supabase には一切接続しない。
# 本番の構成は docs/generated/db-schema.md を見て、必要な表を先に作ってから検証する。
set -euo pipefail
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="${PG_SANDBOX_DIR:-/tmp/terra-pg}"
PORT="${PG_SANDBOX_PORT:-5490}"
PSQL=("$BIN/../bin/psql" -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
[ -x "${PSQL[0]}" ] || PSQL[0]=psql

as_pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$*"; else bash -c "$*"; fi; }

case "${1:-}" in
  start)
    if [ ! -d "$DIR/data" ]; then
      mkdir -p "$DIR"; [ "$(id -u)" = 0 ] && chown postgres "$DIR"
      as_pg "$BIN/initdb -D $DIR/data -U postgres >/dev/null"
    fi
    as_pg "$BIN/pg_ctl -D $DIR/data -o '-k $DIR -p $PORT' -l $DIR/log status >/dev/null 2>&1 || $BIN/pg_ctl -D $DIR/data -o '-k $DIR -p $PORT' -l $DIR/log start >/dev/null"
    sleep 1
    "${PSQL[@]}" <<'SQL'
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  end if;
end $$;
grant usage on schema public to anon, authenticated, service_role;
create schema if not exists auth;
create or replace function auth.uid() returns uuid language sql stable
  as $f$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $f$;
grant usage on schema auth to anon, authenticated, service_role;
SQL
    echo "起動しました（$DIR, port $PORT）"
    ;;
  run)
    f="${2:?SQL ファイルを指定}"
    "${PSQL[@]}" -f "$f" >/dev/null && echo "1回目: 成功"
    "${PSQL[@]}" -f "$f" >/dev/null && echo "2回目: 成功（冪等）"
    ;;
  psql)
    shift; "${PSQL[@]}" "$@"
    ;;
  stop)
    as_pg "$BIN/pg_ctl -D $DIR/data stop >/dev/null" && echo "停止しました"
    ;;
  *)
    sed -n '2,10p' "$0"; exit 1;;
esac
