-- 小幅正确性／清理优化：
-- 1) get_media_stats 改为直接查基表，按类型用 enum 等值过滤（不再经 v_all_media）。
-- 2) 新增瘦卡片视图 v_media_cards（各类型分支只保留列表／卡片列），列表路径改读此视图；保留 v_all_media。
-- 注意：tv_show／album 的 status／日期聚合逻辑须与 v_all_media 手工保持同步（改一侧必改另一侧）。
-- 幂等：CREATE OR REPLACE；无破坏性 DROP；与当前已部署应用向后兼容。
-- 合并即自动上 prod。

-- ---------------------------------------------------------------------------
-- 1) get_media_stats：基表聚合，签名／输出列不变
-- ---------------------------------------------------------------------------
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
  -- 将入参映射为 media_type enum，便于走 idx_media_items_type／复合 type+release_date 索引；
  -- 非法类型得到 null，各分支为空，最终 count(*) 仍返回一行全 0（与旧行为一致）。
  with params as (
    select case p_media_type
      when 'movie' then 'movie'::public.media_type
      when 'tv_show' then 'tv_show'::public.media_type
      when 'album' then 'album'::public.media_type
      when 'music' then 'music'::public.media_type
      when 'book' then 'book'::public.media_type
      else null::public.media_type
    end as media_type
  ),
  upcoming_series as (
    select distinct s.series_id
    from public.tv_seasons as s
    join public.tv_episodes as e on e.season_id = s.id
    join public.media_items as em on em.id = e.id
    left join public.tracking as t on t.media_item_id = e.id
    where (select media_type from params) = 'tv_show'::public.media_type
      and em.release_date >= current_date
      and (t.status is distinct from 'watched'::public.tracking_status)
  ),
  movie_rows as (
    select
      m.id,
      m.release_date as sort_date,
      t.status::text as status
    from public.media_items as m
    left join public.tracking as t on t.media_item_id = m.id
    where (select media_type from params) = 'movie'::public.media_type
      and m.type = 'movie'::public.media_type
  ),
  tv_rows as (
    select
      series.id,
      null::date as sort_date,
      case
        when count(episodes.id) > 0
          and count(t.media_item_id) = count(episodes.id)
          and min(t.status)::text = 'watched'
          and max(t.status)::text = 'watched'
          then 'watched'
        when count(episodes.id) > 0
          and count(t.media_item_id) = count(episodes.id)
          and min(t.status)::text = 'want_to_watch'
          and max(t.status)::text = 'want_to_watch'
          then 'want_to_watch'
        when count(t.media_item_id) > 0 then 'watching'
        else null::text
      end as status
    from public.media_items as series
    left join public.tv_seasons as seasons on seasons.series_id = series.id
    left join public.tv_episodes as episodes on episodes.season_id = seasons.id
    left join public.tracking as t on t.media_item_id = episodes.id
    where (select media_type from params) = 'tv_show'::public.media_type
      and series.type = 'tv_show'::public.media_type
    group by series.id
  ),
  album_rows as (
    select
      album_item.id,
      album_item.release_date as sort_date,
      case
        when count(mu.song_id) > 0
          and count(t.media_item_id) filter (where t.status = 'watched'::public.tracking_status)
            = count(mu.song_id)
          then 'watched'
        when count(t.media_item_id) filter (where t.status = 'watched'::public.tracking_status) > 0
          then 'watching'
        when count(t.media_item_id) filter (where t.status = 'want_to_watch'::public.tracking_status) > 0
          then 'want_to_watch'
        else null::text
      end as status
    from public.media_items as album_item
    join public.music_albums as album on album.media_item_id = album_item.id
    left join public.album_tracks as mu on mu.album_id = album.media_item_id
    left join public.tracking as t on t.media_item_id = mu.song_id
    where (select media_type from params) = 'album'::public.media_type
      and album_item.type = 'album'::public.media_type
    group by album_item.id
  ),
  music_rows as (
    select
      m.id,
      coalesce(m.release_date, album_dates.earliest_album_release) as sort_date,
      t.status::text as status
    from public.media_items as m
    left join lateral (
      select min(ai.release_date) as earliest_album_release
      from public.album_tracks as at
      join public.media_items as ai on ai.id = at.album_id
      where at.song_id = m.id
    ) as album_dates on true
    left join public.tracking as t on t.media_item_id = m.id
    where (select media_type from params) = 'music'::public.media_type
      and m.type = 'music'::public.media_type
  ),
  book_rows as (
    select
      m.id,
      m.release_date as sort_date,
      t.status::text as status
    from public.media_items as m
    join public.books as b on b.media_item_id = m.id
    left join public.tracking as t on t.media_item_id = m.id
    where (select media_type from params) = 'book'::public.media_type
      and m.type = 'book'::public.media_type
  ),
  media as (
    select id, sort_date, status from movie_rows
    union all
    select id, sort_date, status from tv_rows
    union all
    select id, sort_date, status from album_rows
    union all
    select id, sort_date, status from music_rows
    union all
    select id, sort_date, status from book_rows
  )
  select
    count(*) as total,
    count(*) filter (where media.status = 'watched') as watched,
    count(*) filter (where media.status = 'watching') as watching,
    count(*) filter (where media.status = 'want_to_watch') as want,
    case
      when (select media_type from params) = 'tv_show'::public.media_type then
        count(*) filter (
          where media.status is distinct from 'watched'
            and u.series_id is not null
        )
      else
        count(*) filter (where media.sort_date >= current_date)
    end as upcoming,
    count(*) filter (where media.status = 'in_progress') as in_progress
  from media
  left join upcoming_series as u on u.series_id = media.id;
$$;

comment on function public.get_media_stats(text) is
  '按媒体类型统计 total／watched／watching／want／upcoming／in_progress；直接查基表（不用 v_all_media），类型用 enum 等值过滤；图书用 in_progress（在读），影视该列为 0。';

revoke all on function public.get_media_stats(text) from public;
grant execute on function public.get_media_stats(text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) 瘦卡片视图：按媒体类型分支，仅列表／卡片／筛选所需列
--    列集 = MEDIA_CARD_COLUMNS + regions（PostgREST overlaps 筛选）
--    不计算 summary／runtime／casts／directors／characters／authors／alternate_title
-- ---------------------------------------------------------------------------
create or replace view public.v_media_cards
with (security_invoker = true)
as
-- movie
select
  m.id,
  m.type,
  m.title,
  m.cover_url,
  m.release_date as sort_date,
  extract(year from m.release_date)::text as release_year,
  round(avg(t.rating), 1) as rating,
  (select t1.status::text from public.tracking t1 where t1.media_item_id = m.id limit 1) as status,
  (select array_agg(g.name) from public.media_genres mg join public.genres g on g.id = mg.genre_id where mg.media_item_id = m.id) as genres,
  (select array_agg(l.name) from public.media_languages ml join public.languages l on l.id = ml.language_id where ml.media_item_id = m.id) as languages,
  (select array_agg(r.name) from public.media_regions mr join public.regions r on r.id = mr.region_id where mr.media_item_id = m.id) as regions,
  m.release_date as first_air_date,
  m.release_date as last_air_date,
  (select array_agg(p.name order by mc.credit_order) from public.media_credits mc join public.people p on p.id = mc.person_id where mc.media_item_id = m.id and mc.role = 'artist') as artists
from public.media_items m
left join public.tracking t on t.media_item_id = m.id
where m.type = 'movie'::public.media_type
group by m.id
union all
-- tv_show（status／sort_date／release_year／air dates 聚合须与 v_all_media 剧集分支手工同步）
select
  series.id,
  series.type,
  series.title,
  series.cover_url,
  coalesce(
    max(episode_media.release_date) filter (where episode_media.release_date <= current_date),
    min(episode_media.release_date)
  ) as sort_date,
  case
    when min(episode_media.release_date) is null then null::text
    when max(episode_media.release_date) > current_date then extract(year from min(episode_media.release_date))::text || ' - Present'
    when extract(year from min(episode_media.release_date)) = extract(year from max(episode_media.release_date)) then extract(year from min(episode_media.release_date))::text
    else extract(year from min(episode_media.release_date))::text || ' - ' || extract(year from max(episode_media.release_date))::text
  end as release_year,
  round(avg(t.rating), 1) as rating,
  case
    when count(episodes.id) > 0 and count(t.media_item_id) = count(episodes.id) and min(t.status)::text = 'watched' and max(t.status)::text = 'watched' then 'watched'
    when count(episodes.id) > 0 and count(t.media_item_id) = count(episodes.id) and min(t.status)::text = 'want_to_watch' and max(t.status)::text = 'want_to_watch' then 'want_to_watch'
    when count(t.media_item_id) > 0 then 'watching'
    else null::text
  end as status,
  (select array_agg(g.name) from public.media_genres mg join public.genres g on g.id = mg.genre_id where mg.media_item_id = series.id) as genres,
  (select array_agg(l.name) from public.media_languages ml join public.languages l on l.id = ml.language_id where ml.media_item_id = series.id) as languages,
  (select array_agg(r.name) from public.media_regions mr join public.regions r on r.id = mr.region_id where mr.media_item_id = series.id) as regions,
  min(episode_media.release_date) as first_air_date,
  max(episode_media.release_date) as last_air_date,
  (select array_agg(p.name order by mc.credit_order) from public.media_credits mc join public.people p on p.id = mc.person_id where mc.media_item_id = series.id and mc.role = 'artist') as artists
from public.media_items series
left join public.tv_seasons seasons on seasons.series_id = series.id
left join public.tv_episodes episodes on episodes.season_id = seasons.id
left join public.media_items episode_media on episodes.id = episode_media.id
left join public.tracking t on t.media_item_id = episodes.id
where series.type = 'tv_show'::public.media_type
group by series.id
union all
-- album（status 由 album_tracks＋tracking 聚合，须与 v_all_media 专辑分支手工同步）
select
  album_item.id,
  album_item.type,
  album_item.title,
  album_item.cover_url,
  album_item.release_date as sort_date,
  extract(year from album_item.release_date)::text as release_year,
  public.album_average_rating(album_item.id) as rating,
  case
    when count(mu.song_id) > 0
      and count(t.media_item_id) filter (where t.status = 'watched'::public.tracking_status)
        = count(mu.song_id)
      then 'watched'
    when count(t.media_item_id) filter (where t.status = 'watched'::public.tracking_status) > 0
      then 'watching'
    when count(t.media_item_id) filter (where t.status = 'want_to_watch'::public.tracking_status) > 0
      then 'want_to_watch'
    else null::text
  end as status,
  (select array_agg(g.name) from public.media_genres mg join public.genres g on g.id = mg.genre_id where mg.media_item_id = album_item.id) as genres,
  (
    select array_agg(distinct l.name order by l.name)
    from public.album_tracks track
    join public.media_languages ml on ml.media_item_id = track.song_id
    join public.languages l on l.id = ml.language_id
    where track.album_id = album_item.id
  ) as languages,
  (select array_agg(r.name) from public.media_regions mr join public.regions r on r.id = mr.region_id where mr.media_item_id = album_item.id) as regions,
  album_item.release_date as first_air_date,
  album_item.release_date as last_air_date,
  (select array_agg(p.name order by mc.credit_order) from public.media_credits mc join public.people p on p.id = mc.person_id where mc.media_item_id = album_item.id and mc.role = 'artist') as artists
from public.media_items album_item
join public.music_albums album on album.media_item_id = album_item.id
left join public.album_tracks mu on mu.album_id = album.media_item_id
left join public.tracking t on t.media_item_id = mu.song_id
where album_item.type = 'album'::public.media_type
group by album_item.id
union all
-- music
select
  m.id,
  m.type,
  m.title,
  coalesce(
    nullif(m.cover_url, ''),
    (
      select ai.cover_url
      from public.album_tracks at
      join public.media_items ai on ai.id = at.album_id
      where at.song_id = m.id
        and ai.cover_url is not null
        and nullif(ai.cover_url, '') is not null
      order by ai.release_date asc nulls last, at.disc_number, at.track_number
      limit 1
    )
  ) as cover_url,
  coalesce(m.release_date, album_dates.earliest_album_release) as sort_date,
  extract(year from coalesce(m.release_date, album_dates.earliest_album_release))::text as release_year,
  round(avg(t.rating), 1) as rating,
  (select t1.status::text from public.tracking t1 where t1.media_item_id = m.id limit 1) as status,
  (select array_agg(g.name) from public.media_genres mg join public.genres g on g.id = mg.genre_id where mg.media_item_id = m.id) as genres,
  (select array_agg(l.name) from public.media_languages ml join public.languages l on l.id = ml.language_id where ml.media_item_id = m.id) as languages,
  (select array_agg(r.name) from public.media_regions mr join public.regions r on r.id = mr.region_id where mr.media_item_id = m.id) as regions,
  coalesce(m.release_date, album_dates.earliest_album_release) as first_air_date,
  coalesce(m.release_date, album_dates.earliest_album_release) as last_air_date,
  (select array_agg(p.name order by mc.credit_order) from public.media_credits mc join public.people p on p.id = mc.person_id where mc.media_item_id = m.id and mc.role = 'artist') as artists
from public.media_items m
left join lateral (
  select min(ai.release_date) as earliest_album_release
  from public.album_tracks at
  join public.media_items ai on ai.id = at.album_id
  where at.song_id = m.id
) album_dates on true
left join public.tracking t on t.media_item_id = m.id
where m.type = 'music'::public.media_type
group by m.id, album_dates.earliest_album_release
union all
-- book
select
  m.id,
  m.type,
  m.title,
  m.cover_url,
  m.release_date as sort_date,
  extract(year from m.release_date)::text as release_year,
  round(avg(t.rating), 1) as rating,
  (select t1.status::text from public.tracking t1 where t1.media_item_id = m.id limit 1) as status,
  (select array_agg(g.name) from public.media_genres mg join public.genres g on g.id = mg.genre_id where mg.media_item_id = m.id) as genres,
  (select array_agg(l.name) from public.media_languages ml join public.languages l on l.id = ml.language_id where ml.media_item_id = m.id) as languages,
  (select array_agg(r.name) from public.media_regions mr join public.regions r on r.id = mr.region_id where mr.media_item_id = m.id) as regions,
  m.release_date as first_air_date,
  m.release_date as last_air_date,
  (select array_agg(p.name order by mc.credit_order) from public.media_credits mc join public.people p on p.id = mc.person_id where mc.media_item_id = m.id and mc.role = 'artist') as artists
from public.media_items m
join public.books b on b.media_item_id = m.id
left join public.tracking t on t.media_item_id = m.id
where m.type = 'book'::public.media_type
group by m.id;

comment on view public.v_media_cards is
  '列表／卡片瘦视图：按 movie／tv_show／album／music／book 分支，只含卡片与筛选列；详情与搜索仍用 v_all_media。';

grant select on public.v_media_cards to anon, authenticated, service_role;
