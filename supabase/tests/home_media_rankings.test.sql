-- pgTAP：v_home_media_rankings 存在、security_invoker、公开可读，含 authors／ranking，无详情列。
begin;
select plan(9);

select has_view('public', 'v_home_media_rankings', 'v_home_media_rankings view exists');

select ok(
  (select reloptions @> array['security_invoker=true']
   from pg_class c
   join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relname = 'v_home_media_rankings'),
  'v_home_media_rankings uses security_invoker'
);

select ok(
  has_table_privilege('anon', 'public.v_home_media_rankings', 'SELECT')
    and has_table_privilege('authenticated', 'public.v_home_media_rankings', 'SELECT')
    and has_table_privilege('service_role', 'public.v_home_media_rankings', 'SELECT'),
  'public roles can select v_home_media_rankings'
);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'v_home_media_rankings'
      and column_name = 'ranking'
  ),
  'v_home_media_rankings exposes ranking'
);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'v_home_media_rankings'
      and column_name = 'authors'
  ),
  'v_home_media_rankings exposes authors'
);

select is(
  (
    select count(*)::integer
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'v_home_media_rankings'
      and column_name in ('summary', 'casts', 'directors', 'alternate_title', 'runtime')
  ),
  0,
  'v_home_media_rankings omits detail-only columns'
);

select ok(
  not exists (
    select 1
    from public.v_home_media_rankings
    where type::text not in ('movie', 'tv_show', 'album', 'book')
  ),
  'v_home_media_rankings only includes catalog ranking types'
);

-- 无作者时视图返回 '{}'（与 /api/top-media 的 [] 一致），不用 NULL。
select ok(
  not exists (
    select 1
    from public.v_home_media_rankings
    where authors is null
  ),
  'v_home_media_rankings authors is never null (empty array when no authors)'
);

-- 图书 authors 与 v_all_media 内容一致（NULL 与 '{}' 等价比较）。
select ok(
  not exists (
    select 1
    from public.v_home_media_rankings h
    join public.v_all_media a on a.id = h.id
    where h.type = 'book'::public.media_type
      and coalesce(h.authors, '{}'::text[]) is distinct from coalesce(a.authors, '{}'::text[])
  ),
  'book authors in v_home_media_rankings match v_all_media'
);

select * from finish();
