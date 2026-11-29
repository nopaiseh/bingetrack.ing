-- 清理 v_media_cards 中 movie／tv_show 分支无意义的 artists 相关子查询（影视类型无 artist credit），改为 null::text[]。
-- 幂等：CREATE OR REPLACE VIEW；列集与返回类型不变，与已部署应用完全向后兼容。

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
  null::text[] as artists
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
  null::text[] as artists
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
  '列表／卡片瘦视图：按 movie／tv_show／album／music／book 分支，只含卡片与筛选列（影视分支 artists 恒为 null）；详情与搜索仍用 v_all_media。';

grant select on public.v_media_cards to anon, authenticated, service_role;
