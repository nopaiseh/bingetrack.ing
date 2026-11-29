-- pgTAP：五类型小夹具（含剧集／专辑聚合）下，v_media_cards 与 get_media_stats 相对 v_all_media 非平凡对齐。
begin;
select plan(17);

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

-- ---------------------------------------------------------------------------
-- 夹具：movie／tv_show（watching 聚合）／album（watching 聚合）／music／book
-- ---------------------------------------------------------------------------
insert into public.people (id, name) values
  ('c1000000-0000-4000-8000-000000000001', '卡片测艺人'),
  ('c1000000-0000-4000-8000-000000000002', '卡片测作者');

insert into public.media_items (id, type, title, release_date, cover_url, runtime) values
  ('c2000000-0000-4000-8000-000000000001', 'movie', '卡片测电影', '2024-05-01', 'https://example.com/c-m.jpg', 100),
  ('c2000000-0000-4000-8000-000000000010', 'tv_show', '卡片测剧-在看', '2024-01-01', 'https://example.com/c-s.jpg', null),
  ('c2000000-0000-4000-8000-000000000011', 'tv_season', '卡片测季', '2024-01-01', null, null),
  ('c2000000-0000-4000-8000-000000000012', 'tv_episode', '卡片测集1', '2024-01-08', null, 45),
  ('c2000000-0000-4000-8000-000000000013', 'tv_episode', '卡片测集2', '2024-01-15', null, 45),
  ('c2000000-0000-4000-8000-000000000020', 'album', '卡片测专辑-在听', '2024-02-01', 'https://example.com/c-a.jpg', null),
  ('c2000000-0000-4000-8000-000000000021', 'music', '卡片测曲A', '2024-02-01', null, 200),
  ('c2000000-0000-4000-8000-000000000022', 'music', '卡片测曲B', '2024-02-02', null, 210),
  ('c2000000-0000-4000-8000-000000000030', 'music', '卡片测单曲', '2024-03-01', null, 180),
  ('c2000000-0000-4000-8000-000000000040', 'book', '卡片测图书-在读', '2023-08-01', 'https://example.com/c-b.jpg', null);

insert into public.tv_seasons (id, series_id, season_number) values
  ('c2000000-0000-4000-8000-000000000011', 'c2000000-0000-4000-8000-000000000010', 1);
insert into public.tv_episodes (id, season_id, episode_number) values
  ('c2000000-0000-4000-8000-000000000012', 'c2000000-0000-4000-8000-000000000011', 1),
  ('c2000000-0000-4000-8000-000000000013', 'c2000000-0000-4000-8000-000000000011', 2);

insert into public.music_albums (media_item_id, track_count, label) values
  ('c2000000-0000-4000-8000-000000000020', 2, '卡片厂牌');
insert into public.music (media_item_id) values
  ('c2000000-0000-4000-8000-000000000021'),
  ('c2000000-0000-4000-8000-000000000022'),
  ('c2000000-0000-4000-8000-000000000030');
insert into public.album_tracks (album_id, song_id, disc_number, track_number) values
  ('c2000000-0000-4000-8000-000000000020', 'c2000000-0000-4000-8000-000000000021', 1, 1),
  ('c2000000-0000-4000-8000-000000000020', 'c2000000-0000-4000-8000-000000000022', 1, 2);
insert into public.books (media_item_id, page_count, publisher) values
  ('c2000000-0000-4000-8000-000000000040', 320, '卡片社');

-- 电影已看；剧集一集已看一集想看 → watching；专辑一曲已听 → watching；单曲想听；图书在读
insert into public.tracking (media_item_id, status, rating) values
  ('c2000000-0000-4000-8000-000000000001', 'watched', 8.0),
  ('c2000000-0000-4000-8000-000000000012', 'watched', 7.5),
  ('c2000000-0000-4000-8000-000000000013', 'want_to_watch', null),
  ('c2000000-0000-4000-8000-000000000021', 'watched', 9.0),
  ('c2000000-0000-4000-8000-000000000030', 'want_to_watch', null),
  ('c2000000-0000-4000-8000-000000000040', 'in_progress', null);

insert into public.media_credits (media_item_id, person_id, role, credit_order) values
  ('c2000000-0000-4000-8000-000000000020', 'c1000000-0000-4000-8000-000000000001', 'artist', 0),
  ('c2000000-0000-4000-8000-000000000030', 'c1000000-0000-4000-8000-000000000001', 'artist', 0),
  ('c2000000-0000-4000-8000-000000000040', 'c1000000-0000-4000-8000-000000000002', 'author', 0);

-- 比较前断言夹具非空且覆盖五类型／聚合状态
select cmp_ok(
  (select count(*)::integer from public.v_media_cards where id::text like 'c2%'),
  '>',
  0,
  'fixture yields v_media_cards rows'
);

select is(
  (
    select array_agg(type::text order by type::text)
    from (
      select distinct type from public.v_media_cards where id::text like 'c2%'
    ) d
  ),
  array['album','book','movie','music','tv_show']::text[],
  'fixture covers all five catalog media types'
);

select is(
  (select status from public.v_media_cards where id = 'c2000000-0000-4000-8000-000000000010'),
  'watching',
  'fixture tv_show aggregates to watching'
);

select is(
  (select status from public.v_media_cards where id = 'c2000000-0000-4000-8000-000000000020'),
  'watching',
  'fixture album aggregates to watching'
);

select cmp_ok(
  (select total::integer from public.get_media_stats('movie')),
  '>',
  0,
  'get_media_stats(movie) total > 0 with fixture'
);

-- 卡片列与 v_all_media 同语义（夹具子集，按 id 对齐）。
select results_eq(
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_media_cards
    where id::text like 'c2%'
    order by id
  $$,
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_all_media
    where id::text like 'c2%'
    order by id
  $$,
  'v_media_cards card columns match v_all_media on fixture rows'
);

-- get_media_stats 各类型相对 v_all_media 口径（非平凡：total>0）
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
  'get_media_stats(movie) matches v_all_media semantics'
);

select results_eq(
  $$select total, watched, watching, want from public.get_media_stats('tv_show')$$,
  $$
    select
      count(*)::bigint as total,
      count(*) filter (where media.status = 'watched')::bigint as watched,
      count(*) filter (where media.status = 'watching')::bigint as watching,
      count(*) filter (where media.status = 'want_to_watch')::bigint as want
    from public.v_all_media as media
    where media.type::text = 'tv_show'
  $$,
  'get_media_stats(tv_show) matches v_all_media status aggregates'
);

select results_eq(
  $$select total, watched, watching, want from public.get_media_stats('album')$$,
  $$
    select
      count(*)::bigint as total,
      count(*) filter (where media.status = 'watched')::bigint as watched,
      count(*) filter (where media.status = 'watching')::bigint as watching,
      count(*) filter (where media.status = 'want_to_watch')::bigint as want
    from public.v_all_media as media
    where media.type::text = 'album'
  $$,
  'get_media_stats(album) matches v_all_media status aggregates'
);

select results_eq(
  $$select * from public.get_media_stats('music')$$,
  $$
    select
      count(*) as total,
      count(*) filter (where media.status = 'watched') as watched,
      count(*) filter (where media.status = 'watching') as watching,
      count(*) filter (where media.status = 'want_to_watch') as want,
      count(*) filter (where media.sort_date >= current_date) as upcoming,
      count(*) filter (where media.status = 'in_progress') as in_progress
    from public.v_all_media as media
    where media.type::text = 'music'
  $$,
  'get_media_stats(music) matches v_all_media semantics'
);

select results_eq(
  $$select * from public.get_media_stats('book')$$,
  $$
    select
      count(*) as total,
      count(*) filter (where media.status = 'watched') as watched,
      count(*) filter (where media.status = 'watching') as watching,
      count(*) filter (where media.status = 'want_to_watch') as want,
      count(*) filter (where media.sort_date >= current_date) as upcoming,
      count(*) filter (where media.status = 'in_progress') as in_progress
    from public.v_all_media as media
    where media.type::text = 'book'
  $$,
  'get_media_stats(book) matches v_all_media semantics'
);

-- 函数体不再引用 v_all_media（确认基表重写）。
select ok(
  position('v_all_media' in lower(pg_get_functiondef('public.get_media_stats(text)'::regprocedure))) = 0,
  'get_media_stats definition does not reference v_all_media'
);

select * from finish();
rollback;
