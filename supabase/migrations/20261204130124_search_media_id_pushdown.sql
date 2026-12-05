-- search_media：先收集命中 id，再按 id 数组取 v_all_media 列，避免
-- `select m.* from v_all_media m where m.id in (子查询)` 先展开整视图再过滤。
-- 注意：过滤条件不能包在 CASE 里，否则规划器无法把 id 谓词下推进 UNION ALL 视图。
-- 签名、返回类型、语义、排序（函数本身无 ORDER BY，排序仍由调用方决定）不变；
-- 不新增索引、不改语句超时。合并后经 Supabase GitHub 集成自动上 prod（joqrnccvdusgggzghbqo）。

create or replace function public.search_media(
  p_query text default null,
  p_types text[] default '{}',
  p_series_only boolean default false,
  p_credit_roles text[] default '{}'
) returns setof public.v_all_media
language sql
stable
security invoker
parallel safe
as $$
  with opts as (
    select
      nullif(btrim(coalesce(p_query, '')), '') as term,
      coalesce(p_types, '{}') as types,
      coalesce(p_credit_roles, '{}') as roles,
      coalesce(p_series_only, false) as series_only
  ), all_role_codes as (
    select coalesce(array_agg(cr.code order by cr.sort_order), '{}'::text[]) as codes
    from public.credit_roles cr
  ), scope as (
    select
      term,
      '%' || replace(replace(replace(term, E'\\', E'\\\\'), '%', E'\\%'), '_', E'\\_') || '%' as pattern,
      series_only,
      all_categories,
      case
        when all_categories then array['movie', 'tv_show', 'album', 'music', 'book']
        else types
      end as searched_types,
      all_categories or series_only as searches_series,
      case
        when all_categories or (cardinality(roles) = 0 and cardinality(types) > 0)
          then (select codes from all_role_codes)
        else roles
      end as searched_roles,
      cardinality(roles) > 0 as require_person
    from (
      select *, term is not null and cardinality(types) = 0 and not series_only and cardinality(roles) = 0 as all_categories
      from opts
    ) resolved
  ), series_members as (
    select mis.media_item_id as id
    from public.media_item_series mis
    join public.media_series ms on ms.id = mis.series_id
    cross join scope
    where scope.searches_series
      and (scope.term is null or ms.name ilike scope.pattern escape E'\\')
  ), matched as (
    select id from series_members cross join scope
    where scope.term is not null
      and not scope.require_person
    union
    -- 标题命中只读基表列，避免为收集 id 而展开 v_all_media。
    select m.id
    from public.media_items m cross join scope
    where scope.term is not null
      and not scope.require_person
      and m.type::text = any(scope.searched_types)
      and (m.title ilike scope.pattern escape E'\\' or m.alternate_title ilike scope.pattern escape E'\\')
    union
    select m.id
    from public.media_items m cross join scope
    where scope.term is not null
      and not scope.require_person
      and scope.series_only
      and (m.title ilike scope.pattern escape E'\\' or m.alternate_title ilike scope.pattern escape E'\\')
      and exists (select 1 from public.media_item_series s where s.media_item_id = m.id)
    union
    select mc.media_item_id
    from public.media_credits mc
    join public.people p on p.id = mc.person_id
    join public.media_items mi on mi.id = mc.media_item_id
    cross join scope
    where scope.term is not null
      and cardinality(scope.searched_roles) > 0
      and mc.role = any(scope.searched_roles)
      and (p.name ilike scope.pattern escape E'\\' or p.alternate_name ilike scope.pattern escape E'\\')
      and (
        cardinality(scope.searched_types) = 0
        or mi.type::text = any(scope.searched_types)
      )
      and (
        not scope.series_only
        or exists (select 1 from public.media_item_series s where s.media_item_id = mc.media_item_id)
      )
  ), result_ids as (
    -- 关键词：matched 已含标题／系列名／演职命中。
    select id from matched
    where exists (select 1 from scope s where s.term is not null)
    union
    -- 无关键词 + 系列浏览：系列成员 ∪（可选）类型命中。
    select id from series_members
    where exists (select 1 from scope s where s.term is null and s.series_only)
    union
    select mi.id
    from public.media_items mi
    cross join scope
    where scope.term is null
      and scope.series_only
      and cardinality(scope.searched_types) > 0
      and mi.type::text = any(scope.searched_types)
    union
    -- 无关键词、非系列：按类型浏览；无类型则取目录可见类型的全部 id。
    select mi.id
    from public.media_items mi
    cross join scope
    where scope.term is null
      and not scope.series_only
      and cardinality(scope.searched_types) > 0
      and mi.type::text = any(scope.searched_types)
    union
    select mi.id
    from public.media_items mi
    cross join scope
    where scope.term is null
      and not scope.series_only
      and cardinality(scope.searched_types) = 0
      and mi.type in (
        'movie'::public.media_type,
        'tv_show'::public.media_type,
        'album'::public.media_type,
        'music'::public.media_type,
        'book'::public.media_type
      )
  )
  -- 顶层必须是裸的 id = any(array(...))，CASE 会阻止谓词下推进 v_all_media。
  select m.*
  from public.v_all_media m
  where m.id = any(array(select id from result_ids));
$$;

revoke all on function public.search_media(text, text[], boolean, text[]) from public;
grant execute on function public.search_media(text, text[], boolean, text[]) to anon, authenticated, service_role;
alter function public.search_media(text, text[], boolean, text[]) set search_path = '';

comment on function public.search_media(text, text[], boolean, text[]) is
  'Search v_all_media by keyword / type / series / credit role; filter ids before expanding the view.';
