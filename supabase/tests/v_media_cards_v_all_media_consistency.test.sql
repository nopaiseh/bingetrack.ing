-- pgTAP 回归保护：验证 v_media_cards 与 v_all_media 共有列的 schema 类型一致、
-- 五类媒体在各类边界状态／日期／聚合下共有列逐行一致，以及 movie／tv_show 分支 artists 恒为 null。
begin;
select plan(8);

-- 1) v_media_cards 的每一列都存在于 v_all_media 且列类型（udt_name）一致
select results_eq(
  $$
    select column_name::text, udt_name::text
    from information_schema.columns
    where table_schema = 'public' and table_name = 'v_media_cards'
    order by column_name
  $$,
  $$
    select a.column_name::text, a.udt_name::text
    from information_schema.columns a
    join information_schema.columns c
      on c.table_schema = a.table_schema
     and c.column_name = a.column_name
    where a.table_schema = 'public'
      and a.table_name = 'v_all_media'
      and c.table_name = 'v_media_cards'
    order by a.column_name
  $$,
  'v_media_cards columns are a type-compatible subset of v_all_media'
);

-- ---------------------------------------------------------------------------
-- 夹具：覆盖 movie／tv_show（全看／跨年／在播 Present／无集）／album（全听／在听／想听）／music（独立单曲＋继承专辑日期封面）／book
-- ---------------------------------------------------------------------------
insert into public.people (id, name) values
  ('d1000000-0000-4000-8000-000000000001', '一致测艺人甲'),
  ('d1000000-0000-4000-8000-000000000002', '一致测艺人乙'),
  ('d1000000-0000-4000-8000-000000000003', '一致测作者');

insert into public.genres (id, name) values
  ('d3000000-0000-4000-8000-000000000001', '一致测剧情');
insert into public.languages (id, name) values
  ('d4000000-0000-4000-8000-000000000001', '一致测华语'),
  ('d4000000-0000-4000-8000-000000000002', '一致测日语');
insert into public.regions (id, name) values
  ('d5000000-0000-4000-8000-000000000001', '一致测新加坡');

insert into public.media_items (id, type, title, release_date, cover_url, runtime) values
  -- movie
  ('d2000000-0000-4000-8000-000000000001', 'movie', '一致测电影', '2024-06-15', 'https://example.com/d-m.jpg', 120),
  -- tv_show 1：跨年完结（watched）
  ('d2000000-0000-4000-8000-000000000010', 'tv_show', '一致测跨年剧', '2022-01-01', 'https://example.com/d-s1.jpg', null),
  ('d2000000-0000-4000-8000-000000000011', 'tv_season', '第一季', '2022-01-01', null, null),
  ('d2000000-0000-4000-8000-000000000012', 'tv_episode', '第1集', '2022-03-01', null, 45),
  ('d2000000-0000-4000-8000-000000000013', 'tv_episode', '第2集', '2023-05-01', null, 45),
  -- tv_show 2：含未来集（Present + watching）
  ('d2000000-0000-4000-8000-000000000020', 'tv_show', '一致测在播剧', '2024-01-01', null, null),
  ('d2000000-0000-4000-8000-000000000021', 'tv_season', '第一季', '2024-01-01', null, null),
  ('d2000000-0000-4000-8000-000000000022', 'tv_episode', '已播集', '2024-04-01', null, 40),
  ('d2000000-0000-4000-8000-000000000023', 'tv_episode', '未来集', '2099-01-01', null, 40),
  -- tv_show 3：无集（null status / null release_year）
  ('d2000000-0000-4000-8000-000000000030', 'tv_show', '一致测空剧', null, null, null),
  -- album：双曲（一听一想听 → watching，聚合不同语言）
  ('d2000000-0000-4000-8000-000000000040', 'album', '一致测专辑', '2024-02-14', 'https://example.com/d-a.jpg', null),
  -- music 1：缺自有日期与封面，应继承专辑日期与封面
  ('d2000000-0000-4000-8000-000000000041', 'music', '一致测专辑曲A', null, null, 200),
  -- music 2：有自有日期，封面遵循 media_items_child_cover_url_null_check 置空并继承专辑封面
  ('d2000000-0000-4000-8000-000000000042', 'music', '一致测专辑曲B', '2024-02-20', null, 180),
  -- book
  ('d2000000-0000-4000-8000-000000000050', 'book', '一致测图书', '2023-11-11', 'https://example.com/d-b.jpg', null);

insert into public.tv_seasons (id, series_id, season_number) values
  ('d2000000-0000-4000-8000-000000000011', 'd2000000-0000-4000-8000-000000000010', 1),
  ('d2000000-0000-4000-8000-000000000021', 'd2000000-0000-4000-8000-000000000020', 1);

insert into public.tv_episodes (id, season_id, episode_number) values
  ('d2000000-0000-4000-8000-000000000012', 'd2000000-0000-4000-8000-000000000011', 1),
  ('d2000000-0000-4000-8000-000000000013', 'd2000000-0000-4000-8000-000000000011', 2),
  ('d2000000-0000-4000-8000-000000000022', 'd2000000-0000-4000-8000-000000000021', 1),
  ('d2000000-0000-4000-8000-000000000023', 'd2000000-0000-4000-8000-000000000021', 2);

insert into public.music_albums (media_item_id, track_count, label) values
  ('d2000000-0000-4000-8000-000000000040', 2, '一致厂牌');
insert into public.music (media_item_id) values
  ('d2000000-0000-4000-8000-000000000041'),
  ('d2000000-0000-4000-8000-000000000042');
insert into public.album_tracks (album_id, song_id, disc_number, track_number) values
  ('d2000000-0000-4000-8000-000000000040', 'd2000000-0000-4000-8000-000000000041', 1, 1),
  ('d2000000-0000-4000-8000-000000000040', 'd2000000-0000-4000-8000-000000000042', 1, 2);
insert into public.books (media_item_id, page_count, publisher) values
  ('d2000000-0000-4000-8000-000000000050', 256, '一致出版社');

insert into public.media_genres (media_item_id, genre_id) values
  ('d2000000-0000-4000-8000-000000000001', 'd3000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000010', 'd3000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000040', 'd3000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000050', 'd3000000-0000-4000-8000-000000000001');

insert into public.media_languages (media_item_id, language_id) values
  ('d2000000-0000-4000-8000-000000000001', 'd4000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000041', 'd4000000-0000-4000-8000-000000000002'),
  ('d2000000-0000-4000-8000-000000000042', 'd4000000-0000-4000-8000-000000000001');

insert into public.media_regions (media_item_id, region_id) values
  ('d2000000-0000-4000-8000-000000000001', 'd5000000-0000-4000-8000-000000000001'),
  ('d2000000-0000-4000-8000-000000000040', 'd5000000-0000-4000-8000-000000000001');

insert into public.tracking (media_item_id, status, rating) values
  ('d2000000-0000-4000-8000-000000000001', 'watched', 8.5),
  ('d2000000-0000-4000-8000-000000000012', 'watched', 8.0),
  ('d2000000-0000-4000-8000-000000000013', 'watched', 9.0),
  ('d2000000-0000-4000-8000-000000000022', 'watched', 7.5),
  ('d2000000-0000-4000-8000-000000000041', 'watched', 9.0),
  ('d2000000-0000-4000-8000-000000000042', 'want_to_watch', null),
  ('d2000000-0000-4000-8000-000000000050', 'in_progress', 8.0);

insert into public.media_credits (media_item_id, person_id, role, credit_order) values
  ('d2000000-0000-4000-8000-000000000040', 'd1000000-0000-4000-8000-000000000002', 'artist', 1),
  ('d2000000-0000-4000-8000-000000000040', 'd1000000-0000-4000-8000-000000000001', 'artist', 0),
  ('d2000000-0000-4000-8000-000000000041', 'd1000000-0000-4000-8000-000000000001', 'artist', 0),
  ('d2000000-0000-4000-8000-000000000050', 'd1000000-0000-4000-8000-000000000003', 'author', 0);

-- 2) 夹具覆盖全部五类媒体
select is(
  (
    select array_agg(type::text order by type::text)
    from (select distinct type from public.v_media_cards where id::text like 'd2%') t
  ),
  array['album','book','movie','music','tv_show']::text[],
  'consistency fixture covers all five catalog media types'
);

-- 3) 夹具集上共有 14 列与 v_all_media 逐行完全一致
select results_eq(
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_media_cards
    where id::text like 'd2%'
    order by id
  $$,
  $$
    select
      id, type, title, cover_url, sort_date, release_year, rating, status,
      genres, languages, regions, first_air_date, last_air_date, artists
    from public.v_all_media
    where id::text like 'd2%'
    order by id
  $$,
  'v_media_cards matches v_all_media across all 14 shared columns on fixture rows'
);

-- 4) 全库范围内 v_media_cards 与 v_all_media 共有列双向差集为空
select is_empty(
  $$
    (
      select
        id, type, title, cover_url, sort_date, release_year, rating, status,
        genres, languages, regions, first_air_date, last_air_date, artists
      from public.v_media_cards
      except
      select
        id, type, title, cover_url, sort_date, release_year, rating, status,
        genres, languages, regions, first_air_date, last_air_date, artists
      from public.v_all_media
    )
    union all
    (
      select
        id, type, title, cover_url, sort_date, release_year, rating, status,
        genres, languages, regions, first_air_date, last_air_date, artists
      from public.v_all_media
      except
      select
        id, type, title, cover_url, sort_date, release_year, rating, status,
        genres, languages, regions, first_air_date, last_air_date, artists
      from public.v_media_cards
    )
  $$,
  'v_media_cards and v_all_media have zero symmetric diff on shared columns'
);

-- 5) movie 与 tv_show 分支的 artists 恒为 null
select ok(
  not exists (
    select 1
    from public.v_media_cards
    where type in ('movie'::public.media_type, 'tv_show'::public.media_type)
      and artists is not null
  ),
  'v_media_cards artists is always null for movie and tv_show'
);

-- 6) 专辑 artists 按 credit_order 排序，曲目继承专辑日期与封面
select is(
  (select artists from public.v_media_cards where id = 'd2000000-0000-4000-8000-000000000040'),
  array['一致测艺人甲', '一致测艺人乙']::text[],
  'v_media_cards preserves album artists ordered by credit_order'
);

select is(
  (select cover_url from public.v_media_cards where id = 'd2000000-0000-4000-8000-000000000041'),
  'https://example.com/d-a.jpg',
  'v_media_cards music branch coalesces album cover_url'
);

-- 7) 视图定义中 movie/tv_show 分支不再为 artists 查 media_credits（仅保留 3 处：album/music/book）
select is(
  (
    select count(*)::integer
    from regexp_matches(pg_get_viewdef('public.v_media_cards'::regclass), 'role = ''artist''', 'g')
  ),
  3,
  'v_media_cards view definition only queries artist credits in non-film/tv branches'
);

select * from finish();
rollback;
