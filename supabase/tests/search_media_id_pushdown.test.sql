begin;

select plan(6);

-- 回归：顶层必须用裸的 id = any(array(select id from result_ids))，不能再把过滤塞进 CASE / IN。
select ok(
  pg_get_functiondef('public.search_media(text, text[], boolean, text[])'::regprocedure)
    like '%m.id = any(array(select id from result_ids))%',
  'search_media pushes result_ids with bare = any(array(...))'
);

select ok(
  pg_get_functiondef('public.search_media(text, text[], boolean, text[])'::regprocedure)
    not like '%m.id in (select id from matched)%'
    and pg_get_functiondef('public.search_media(text, text[], boolean, text[])'::regprocedure)
      like '%result_ids as (%',
  'search_media collects result_ids and no longer uses id in (matched)'
);

-- 在本事务内挂载旧实现（仅对比，不入迁移），核对结果集与排序一致。
create function public.search_media_old(
  p_query text default null,
  p_types text[] default '{}',
  p_series_only boolean default false,
  p_credit_roles text[] default '{}'
) returns setof public.v_all_media
language sql
stable
security invoker
parallel safe
set search_path = ''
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
    select m.id
    from public.v_all_media m cross join scope
    where scope.term is not null
      and not scope.require_person
      and m.type::text = any(scope.searched_types)
      and (m.title ilike scope.pattern escape E'\\' or m.alternate_title ilike scope.pattern escape E'\\')
    union
    select m.id
    from public.v_all_media m cross join scope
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
  )
  select m.*
  from public.v_all_media m cross join scope
  where case
    when scope.term is not null then m.id in (select id from matched)
    when scope.series_only and cardinality(scope.searched_types) > 0
      then m.type::text = any(scope.searched_types) or m.id in (select id from series_members)
    when scope.series_only then m.id in (select id from series_members)
    when cardinality(scope.searched_types) > 0 then m.type::text = any(scope.searched_types)
    else true
  end;
$$;

insert into public.media_items (id, type, title, alternate_title, release_date)
select
  ('a1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
  (array['movie'::public.media_type, 'tv_show'::public.media_type, 'music'::public.media_type])[1 + (n % 3)],
  '下推回归 ' || n,
  case when n % 7 = 0 then 'Pushdown Alt ' || n else null end,
  date '2018-01-01' + (n || ' days')::interval
from generate_series(1, 400) as n;

insert into public.people (id, name, alternate_name) values
  ('a2000000-0000-4000-8000-000000000001', '下推测试导演', 'Pushdown Director');
insert into public.media_credits (media_item_id, person_id, role, credit_order) values
  ('a1000000-0000-4000-8000-000000000001', 'a2000000-0000-4000-8000-000000000001', 'director', 0),
  ('a1000000-0000-4000-8000-000000000004', 'a2000000-0000-4000-8000-000000000001', 'director', 0);

insert into public.media_series (id, name) values
  ('a3000000-0000-4000-8000-000000000001', '下推测试系列');
insert into public.media_item_series (media_item_id, series_id, position) values
  ('a1000000-0000-4000-8000-000000000002', 'a3000000-0000-4000-8000-000000000001', 1),
  ('a1000000-0000-4000-8000-000000000005', 'a3000000-0000-4000-8000-000000000001', 2);

create temporary table pushdown_cases (
  label text primary key,
  query text,
  types text[],
  series_only boolean,
  roles text[]
);

insert into pushdown_cases (label, query, types, series_only, roles) values
  ('empty keyword browse movies', null, array['movie'], false, '{}'),
  ('keyword all categories', '下推回归', '{}', false, '{}'),
  ('keyword movie only', '下推回归', array['movie'], false, '{}'),
  ('keyword no hits', '绝不存在的关键词xyzzy', '{}', false, '{}'),
  ('person role', '下推测试导演', '{}', false, array['director']),
  ('series keyword', '下推测试系列', '{}', false, '{}'),
  ('series only browse', null, '{}', true, '{}'),
  ('series only + type', null, array['movie'], true, '{}'),
  ('series only keyword title', '下推回归 2', '{}', true, '{}'),
  ('like escape percent', '%', array['movie'], false, '{}');

select ok(
  not exists (
    select 1
    from pushdown_cases c
    where exists (
      select id from public.search_media(c.query, c.types, c.series_only, c.roles)
      except
      select id from public.search_media_old(c.query, c.types, c.series_only, c.roles)
    )
    or exists (
      select id from public.search_media_old(c.query, c.types, c.series_only, c.roles)
      except
      select id from public.search_media(c.query, c.types, c.series_only, c.roles)
    )
  ),
  'new and old search_media agree on id sets for representative cases'
);

select ok(
  not exists (
    select 1
    from pushdown_cases c
    where exists (
      select n.id, n.ord
      from (
        select id, row_number() over (
          order by sort_date desc nulls last, first_air_date desc nulls last, id asc
        ) as ord
        from public.search_media(c.query, c.types, c.series_only, c.roles)
      ) n
      full outer join (
        select id, row_number() over (
          order by sort_date desc nulls last, first_air_date desc nulls last, id asc
        ) as ord
        from public.search_media_old(c.query, c.types, c.series_only, c.roles)
      ) o on n.ord = o.ord
      where n.id is distinct from o.id
    )
  ),
  'new and old search_media agree on app sort order for representative cases'
);

select is(
  (select count(*)::integer from public.search_media('下推回归', array['movie'])),
  (select count(*)::integer from public.search_media_old('下推回归', array['movie'])),
  'movie keyword counts match between new and old'
);

select ok(
  (
    select count(*) from (
      select id
      from public.search_media('下推回归')
      order by sort_date desc nulls last, first_air_date desc nulls last, id asc
      offset 50 limit 25
    ) page
  ) = 25
  and not exists (
    select 1
    from (
      select id, row_number() over (
        order by sort_date desc nulls last, first_air_date desc nulls last, id asc
      ) as ord
      from public.search_media('下推回归')
    ) n
    full outer join (
      select id, row_number() over (
        order by sort_date desc nulls last, first_air_date desc nulls last, id asc
      ) as ord
      from public.search_media_old('下推回归')
    ) o using (ord)
    where ord between 51 and 75
      and n.id is distinct from o.id
  ),
  'offset/limit window matches between new and old under app sort'
);

select * from finish();
rollback;
