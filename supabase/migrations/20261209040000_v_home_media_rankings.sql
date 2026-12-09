-- 首页全时段精选瘦视图：在 v_media_cards 上按 type 分区按评分排名。
-- 一次查询即可取齐 movie／tv_show／album／book 的前 N 名（应用侧 .lte('ranking', N)）。
-- 列与 security_invoker 与 v_media_cards 对齐；无新增数据暴露；不含详情列。

create or replace view public.v_home_media_rankings
with (security_invoker = true)
as
select
  id,
  type,
  title,
  cover_url,
  sort_date,
  release_year,
  rating,
  status,
  genres,
  languages,
  regions,
  first_air_date,
  last_air_date,
  artists,
  row_number() over (
    partition by type
    order by rating desc nulls last, id asc
  )::integer as ranking
from public.v_media_cards
where type in (
  'movie'::public.media_type,
  'tv_show'::public.media_type,
  'album'::public.media_type,
  'book'::public.media_type
);

comment on view public.v_home_media_rankings is
  '首页全时段精选：v_media_cards 上按 type 分区的评分排名（ranking）；详情与搜索仍用 v_all_media。';

grant select on public.v_home_media_rankings to anon, authenticated, service_role;
