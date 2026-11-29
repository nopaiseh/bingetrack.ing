-- 合成压测数据：约 1300 条可进 v_all_media／v_media_cards 的目录行（五类型）。
-- 仅本地／CI EXPLAIN 用，勿导入生产。幂等：先清本脚本 UUID 前缀再插入。
--
-- 规模（目录行合计 1300）：
--   movie 450 | tv_show 100（各 1 季 4 集）| album 120（各 4 曲）| music 480 | book 150
--
-- 用法（本地已应用迁移的库）：
--   psql "$LOCAL_DB_URL" -v ON_ERROR_STOP=1 -f supabase/fixtures/explain_scale_seed.sql

begin;

-- 清理本脚本命名空间（e0xxxxxx…）
delete from public.tracking where media_item_id::text like 'e0%';
delete from public.album_tracks where album_id::text like 'e0%' or song_id::text like 'e0%';
delete from public.music where media_item_id::text like 'e0%';
delete from public.music_albums where media_item_id::text like 'e0%';
delete from public.books where media_item_id::text like 'e0%';
delete from public.tv_episodes where id::text like 'e0%';
delete from public.tv_seasons where id::text like 'e0%';
delete from public.media_credits where media_item_id::text like 'e0%';
delete from public.media_genres where media_item_id::text like 'e0%';
delete from public.media_languages where media_item_id::text like 'e0%';
delete from public.media_regions where media_item_id::text like 'e0%';
delete from public.media_items where id::text like 'e0%';
delete from public.people where id::text like 'e0%';
delete from public.genres where id::text like 'e0%';
delete from public.languages where id::text like 'e0%';
delete from public.regions where id::text like 'e0%';

insert into public.genres (id, name) values
  ('e0000000-0000-4000-8000-000000000001', 'Explain剧情'),
  ('e0000000-0000-4000-8000-000000000002', 'Explain科幻');
insert into public.languages (id, name) values
  ('e0000000-0000-4000-8000-000000000011', 'Explain语');
insert into public.regions (id, name) values
  ('e0000000-0000-4000-8000-000000000021', 'Explain地');
insert into public.people (id, name) values
  ('e0000000-0000-4000-8000-000000000031', 'Explain导演'),
  ('e0000000-0000-4000-8000-000000000032', 'Explain演员'),
  ('e0000000-0000-4000-8000-000000000033', 'Explain艺人'),
  ('e0000000-0000-4000-8000-000000000034', 'Explain作者');

-- movies：450
insert into public.media_items (id, type, title, summary, cover_url, release_date, runtime)
select
  ('e0100000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  'movie'::public.media_type,
  'Explain电影 ' || g,
  'scale seed movie',
  'https://example.com/m/' || g || '.jpg',
  date '2015-01-01' + ((g % 4000))::integer,
  90 + (g % 60)
from generate_series(1, 450) as g;

-- tracking 枚举仅 watched／want_to_watch／in_progress；watching 由剧集／专辑视图聚合推导。
insert into public.tracking (media_item_id, status, rating)
select id,
  (array['watched','want_to_watch'])[1 + (abs(hashtext(id::text)) % 2)]::public.tracking_status,
  case when abs(hashtext(id::text)) % 2 = 0 then 6.0 + (abs(hashtext(id::text)) % 40) / 10.0 else null end
from public.media_items
where id::text like 'e0100000%';

insert into public.media_genres (media_item_id, genre_id)
select id, 'e0000000-0000-4000-8000-000000000001'::uuid from public.media_items where id::text like 'e0100000%';
insert into public.media_languages (media_item_id, language_id)
select id, 'e0000000-0000-4000-8000-000000000011'::uuid from public.media_items where id::text like 'e0100000%';
insert into public.media_regions (media_item_id, region_id)
select id, 'e0000000-0000-4000-8000-000000000021'::uuid from public.media_items where id::text like 'e0100000%';
insert into public.media_credits (media_item_id, person_id, role, credit_order)
select id, 'e0000000-0000-4000-8000-000000000031'::uuid, 'director', 0
from public.media_items where id::text like 'e0100000%';

-- tv_show：100 + season/episode
insert into public.media_items (id, type, title, summary, cover_url, release_date)
select
  ('e0200000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  'tv_show'::public.media_type,
  'Explain剧集 ' || g,
  'scale seed show',
  'https://example.com/s/' || g || '.jpg',
  date '2018-01-01' + (g % 2000)
from generate_series(1, 100) as g;

insert into public.media_items (id, type, title, release_date)
select
  ('e0210000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  'tv_season'::public.media_type,
  'Explain季 ' || g,
  date '2018-01-01' + (g % 2000)
from generate_series(1, 100) as g;

insert into public.tv_seasons (id, series_id, season_number)
select
  ('e0210000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  ('e0200000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  1
from generate_series(1, 100) as g;

-- 每剧 4 集
insert into public.media_items (id, type, title, release_date, runtime)
select
  ('e0220000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + e), 12, '0'))::uuid,
  'tv_episode'::public.media_type,
  'Explain集 ' || g || '-' || e,
  date '2018-01-01' + ((g - 1) * 28 + e * 7),
  42
from generate_series(1, 100) as g
cross join generate_series(1, 4) as e;

insert into public.tv_episodes (id, season_id, episode_number)
select
  ('e0220000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + e), 12, '0'))::uuid,
  ('e0210000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  e
from generate_series(1, 100) as g
cross join generate_series(1, 4) as e;

-- 约 1/3 剧全看完、1/3 部分、其余无 tracking／想看
insert into public.tracking (media_item_id, status, rating)
select
  ('e0220000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + e), 12, '0'))::uuid,
  case
    when g <= 33 then 'watched'::public.tracking_status
    when g <= 66 and e = 1 then 'watched'::public.tracking_status
    when g <= 66 then 'want_to_watch'::public.tracking_status
    else 'want_to_watch'::public.tracking_status
  end,
  case when g <= 33 then 7.5 else null end
from generate_series(1, 80) as g
cross join generate_series(1, 4) as e
where g <= 66 or e <= 2;

insert into public.media_genres (media_item_id, genre_id)
select id, 'e0000000-0000-4000-8000-000000000002'::uuid from public.media_items where id::text like 'e0200000%';
insert into public.media_languages (media_item_id, language_id)
select id, 'e0000000-0000-4000-8000-000000000011'::uuid from public.media_items where id::text like 'e0200000%';

-- albums 120 + music 480
insert into public.media_items (id, type, title, summary, cover_url, release_date)
select
  ('e0300000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  'album'::public.media_type,
  'Explain专辑 ' || g,
  'scale seed album',
  'https://example.com/a/' || g || '.jpg',
  date '2016-01-01' + (g % 3000)
from generate_series(1, 120) as g;

insert into public.music_albums (media_item_id, track_count, label)
select ('e0300000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid, 4, 'Explain厂牌'
from generate_series(1, 120) as g;

insert into public.media_items (id, type, title, release_date, runtime, cover_url)
select
  ('e0310000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + t), 12, '0'))::uuid,
  'music'::public.media_type,
  'Explain曲 ' || g || '-' || t,
  date '2016-01-01' + (g % 3000) + t,
  180 + (t * 10),
  null
from generate_series(1, 120) as g
cross join generate_series(1, 4) as t;

insert into public.music (media_item_id)
select ('e0310000-0000-4000-8000-' || lpad(to_hex(n), 12, '0'))::uuid
from generate_series(1, 480) as n;

insert into public.album_tracks (album_id, song_id, disc_number, track_number)
select
  ('e0300000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  ('e0310000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + t), 12, '0'))::uuid,
  1,
  t
from generate_series(1, 120) as g
cross join generate_series(1, 4) as t;

insert into public.tracking (media_item_id, status, rating)
select
  ('e0310000-0000-4000-8000-' || lpad(to_hex((g - 1) * 4 + t), 12, '0'))::uuid,
  case
    when g <= 40 then 'watched'::public.tracking_status
    when g <= 80 and t <= 2 then 'watched'::public.tracking_status
    when g <= 80 then 'want_to_watch'::public.tracking_status
    else 'want_to_watch'::public.tracking_status
  end,
  case when g <= 40 then 8.0 else null end
from generate_series(1, 100) as g
cross join generate_series(1, 4) as t
where g <= 80 or t = 1;

insert into public.media_credits (media_item_id, person_id, role, credit_order)
select id, 'e0000000-0000-4000-8000-000000000033'::uuid, 'artist', 0
from public.media_items where id::text like 'e0300000%' or id::text like 'e0310000%';

insert into public.media_genres (media_item_id, genre_id)
select id, 'e0000000-0000-4000-8000-000000000001'::uuid from public.media_items where id::text like 'e0300000%';

-- books 150
insert into public.media_items (id, type, title, summary, cover_url, release_date)
select
  ('e0400000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid,
  'book'::public.media_type,
  'Explain图书 ' || g,
  'scale seed book',
  'https://example.com/b/' || g || '.jpg',
  date '2010-01-01' + (g % 5000)
from generate_series(1, 150) as g;

insert into public.books (media_item_id, page_count, publisher)
select ('e0400000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'))::uuid, 200 + (g % 400), 'Explain社'
from generate_series(1, 150) as g;

insert into public.tracking (media_item_id, status, rating)
select id,
  (array['watched','want_to_watch','in_progress'])[1 + (abs(hashtext(id::text)) % 3)]::public.tracking_status,
  case when abs(hashtext(id::text)) % 3 = 0 then 8.5 else null end
from public.media_items
where id::text like 'e0400000%';

insert into public.media_credits (media_item_id, person_id, role, credit_order)
select id, 'e0000000-0000-4000-8000-000000000034'::uuid, 'author', 0
from public.media_items where id::text like 'e0400000%';

commit;

-- 摘要（可选核对）
select type::text as type, count(*) from public.media_items
where id::text like 'e0%' and type in ('movie','tv_show','album','music','book')
group by type order by 1;
