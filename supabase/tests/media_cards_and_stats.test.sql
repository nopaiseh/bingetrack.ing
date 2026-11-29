-- pgTAP：v_media_cards 列集／与 v_all_media 卡片列一致；get_media_stats 不依赖 v_all_media 且结果对齐。
begin;
select plan(8);

select has_view('public', 'v_media_cards', 'v_media_cards view exists');

select ok(
  (select reloptions @> array['security_invoker=true']
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'v_media_cards'),
  'v_media_cards uses security_invoker'
);

select ok(
  has_table_privilege('anon', 'public.v_media_cards', 'SELECT')
    and has_table_privilege('authenticated', 'public.v_media_cards', 'SELECT')
    and has_table_privilege('service_role', 'public.v_media_cards', 'SELECT'),
  'public roles can select v_media_cards'
);

-- 瘦视图不得暴露详情专用列（列表路径不读它们）。
select ok(
  not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'v_media_cards'
      and column_name in ('summary', 'runtime', 'casts', 'directors', 'characters', 'authors', 'alternate_title')
  ),
  'v_media_cards omits detail-only columns'
);

-- 卡片与筛选所需列齐备。
select ok(
  (
    select count(*) = 14
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'v_media_cards'
      and column_name in (
        'id', 'type', 'title', 'cover_url', 'sort_date', 'release_year', 'rating', 'status',
        'genres', 'languages', 'regions', 'first_air_date', 'last_air_date', 'artists'
      )
  ),
  'v_media_cards exposes the fourteen list/card/filter columns'
);

-- 卡片列与 v_all_media 同语义（按 id 对齐）。
select results_eq(
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_media_cards
    order by id
  $$,
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_all_media
    order by id
  $$,
  'v_media_cards card columns match v_all_media'
);

-- get_media_stats 结果仍与 v_all_media 口径一致（回归语义）。
select results_eq(
  $$select * from public.get_media_stats('movie')$$,
  $$
    select
      count(*) as total,
      count(*) filter (where media.status = 'watched') as watched,
      count(*) filter (where media.status = 'watching') as watching,
      count(*) filter (where media.status = 'want_to_watch') as want,
      count(*) filter (where media.sort_date >= current_date) as upcoming,
      count(*) filter (where media.status = 'in_progress') as in_progress
    from public.v_all_media as media
    where media.type::text = 'movie'
  $$,
  'get_media_stats(movie) still matches v_all_media semantics'
);

-- 函数体不再引用 v_all_media（确认基表重写）。
select ok(
  position('v_all_media' in lower(pg_get_functiondef('public.get_media_stats(text)'::regprocedure))) = 0,
  'get_media_stats definition does not reference v_all_media'
);

select * from finish();
rollback;
