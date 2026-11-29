#!/usr/bin/env bash
# 在本地／CI Supabase 库上：载入合成规模数据，对 get_media_stats 与列表计数做
# EXPLAIN (ANALYZE, BUFFERS) 前后对比（旧：读 v_all_media + type::text；新：基表 enum）。
# 不连接生产库。
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# Fail-fast：拒绝非本机 LOCAL_DB_URL（仅 localhost／127.0.0.1／::1）。
LOCAL_DB_URL="$(node "$ROOT/scripts/lib/local-db-url.mjs")"
if [[ -z "${LOCAL_DB_URL}" ]]; then
  echo "local-db-url helper produced empty LOCAL_DB_URL; refusing to continue." >&2
  exit 1
fi
LOCAL_DB_URL_SAFE="$(node "$ROOT/scripts/lib/local-db-url.mjs" --redact)"
OUT_DIR="${OUT_DIR:-/tmp/bingetrack-explain}"
mkdir -p "$OUT_DIR"

if ! psql -X "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -c 'SELECT 1' >/dev/null 2>&1; then
  echo "Local DB not reachable at ${LOCAL_DB_URL_SAFE}" >&2
  exit 1
fi

echo "== seed scale fixture =="
psql -X "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/fixtures/explain_scale_seed.sql \
  | tee "$OUT_DIR/seed-summary.txt"

OLD_FN="$OUT_DIR/old_get_media_stats.sql"
NEW_FN="$ROOT/supabase/migrations/20261129120000_get_media_stats_base_tables_and_media_cards.sql"

# 旧版函数（与 20261127150200 一致）
cat >"$OLD_FN" <<'SQL'
create or replace function public.get_media_stats(p_media_type text)
returns table(
  total bigint,
  watched bigint,
  watching bigint,
  want bigint,
  upcoming bigint,
  in_progress bigint
)
language sql
stable
parallel safe
set search_path to ''
as $$
  with upcoming_series as (
    select distinct s.series_id
    from public.tv_seasons as s
    join public.tv_episodes as e on e.season_id = s.id
    join public.media_items as em on em.id = e.id
    left join public.tracking as t on t.media_item_id = e.id
    where em.release_date >= current_date
      and (t.status is distinct from 'watched')
  )
  select
    count(*) as total,
    count(*) filter (where media.status = 'watched') as watched,
    count(*) filter (where media.status = 'watching') as watching,
    count(*) filter (where media.status = 'want_to_watch') as want,
    case
      when p_media_type = 'tv_show' then
        count(*) filter (
          where media.status is distinct from 'watched'
            and u.series_id is not null
        )
      else
        count(*) filter (where media.sort_date >= current_date)
    end as upcoming,
    count(*) filter (where media.status = 'in_progress') as in_progress
  from public.v_all_media as media
  left join upcoming_series as u on u.series_id = media.id
  where media.type::text = p_media_type;
$$;
SQL

run_explains() {
  local label="$1"
  local out="$OUT_DIR/${label}.txt"
  {
    echo "### label=${label}"
    echo "### catalog counts"
    psql -X "$LOCAL_DB_URL" -c "
      select type::text, count(*)
      from public.v_all_media
      where id::text like 'e0%'
      group by type order by 1;"
    for t in movie tv_show album music book; do
      echo "### get_media_stats('${t}')"
      psql -X "$LOCAL_DB_URL" -c "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) select * from public.get_media_stats('${t}');"
    done
    echo "### list/count movie via v_all_media"
    psql -X "$LOCAL_DB_URL" -c "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
      select id from public.v_all_media where type = 'movie' order by sort_date desc nulls last, id asc limit 30;"
    echo "### list/count movie via v_media_cards"
    psql -X "$LOCAL_DB_URL" -c "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
      select id from public.v_media_cards where type = 'movie' order by sort_date desc nulls last, id asc limit 30;"
    echo "### index probe: type::text vs enum on media_items"
    psql -X "$LOCAL_DB_URL" -c "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
      select count(*) from public.media_items where type::text = 'movie';"
    psql -X "$LOCAL_DB_URL" -c "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT)
      select count(*) from public.media_items where type = 'movie'::public.media_type;"
  } | tee "$out"
}

echo "== BEFORE: install old get_media_stats =="
psql -X "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f "$OLD_FN"
run_explains before

echo "== AFTER: re-apply new migration function/view =="
# 只重放本迁移文件（CREATE OR REPLACE，安全）
psql -X "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f "$NEW_FN"
run_explains after

echo "Wrote explains under ${OUT_DIR}"
ls -la "$OUT_DIR"
