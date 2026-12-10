-- 首页全时段精选瘦视图：在 v_media_cards 上按 type 分区按评分排名，并附带 books authors。
-- 一次查询即可取齐 movie／tv_show／album／book 的前 N 名（应用侧 .lte('ranking', N)）。
-- 不改动 v_media_cards 列集（目录列表仍不选 authors）；authors 仅在本视图用 credit 子查询补齐。
-- security_invoker 与授权与既有卡片视图一致。

create or replace view public.v_home_media_rankings
with (security_invoker = true)
as
select
  c.id,
  c.type,
  c.title,
  c.cover_url,
  c.sort_date,
  c.release_year,
  c.rating,
  c.status,
  c.genres,
  c.languages,
  c.regions,
  c.first_air_date,
  c.last_air_date,
  c.artists,
  coalesce(
    (
      select array_agg(p.name order by mc.credit_order)
      from public.media_credits mc
      join public.people p on p.id = mc.person_id
      where mc.media_item_id = c.id
        and mc.role = 'author'
    ),
    '{}'::text[]
  ) as authors,
  row_number() over (
    partition by c.type
    order by c.rating desc nulls last, c.id asc
  )::integer as ranking
from public.v_media_cards c
where c.type in (
  'movie'::public.media_type,
  'tv_show'::public.media_type,
  'album'::public.media_type,
  'book'::public.media_type
);

comment on view public.v_home_media_rankings is
  '首页全时段精选：v_media_cards 上按 type 分区的评分排名（ranking）+ authors；详情与搜索仍用 v_all_media。';

grant select on public.v_home_media_rankings to anon, authenticated, service_role;
