-- A5 media_credits 独立主键 + A4 差量保存／作用域回归。

begin;
select plan(24);

insert into auth.users(id, email) values
  ('a5000000-0000-4000-8000-000000000001', 'a5-owner@test.invalid');
insert into public.site_owner(user_id) values ('a5000000-0000-4000-8000-000000000001');

-- A5：主键与 UNIQUE
select is(
  (
    select array_agg(a.attname::text order by a.attnum)
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = 'public.media_credits'::regclass
      and i.indisprimary
  ),
  array['id']::text[],
  'media_credits_pkey is {id}'
);

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.media_credits'::regclass
      and conname = 'media_credits_media_person_role_key'
      and contype = 'u'
  ),
  'media_credits_media_person_role_key unique exists'
);

select ok(
  (
    select not a.attisdropped and a.attnotnull
    from pg_attribute a
    where a.attrelid = 'public.media_credits'::regclass
      and a.attname = 'id'
  ),
  'media_credits.id is not null'
);

select ok(
  (
    select pg_get_expr(d.adbin, d.adrelid) ilike '%gen_random_uuid%'
    from pg_attrdef d
    join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
    where a.attrelid = 'public.media_credits'::regclass
      and a.attname = 'id'
  ),
  'media_credits.id has gen_random_uuid default'
);

-- 字典 ↔ CREDIT_ROLE_CODES（与 lib/credits/roles.ts 同步；vitest 另测 TS 常量）
select is(
  (select array_agg(code order by code) from public.credit_roles),
  array[
    'actor','arranger','artist','author','composer','director','featured',
    'guest','host','lyricist','producer','voice_actor','writer'
  ]::text[],
  'credit_roles codes match CREDIT_ROLE_CODES sorted'
);

-- R4：code 不可改
select throws_ok(
  $$update public.credit_roles set code = 'actor_x' where code = 'actor'$$,
  '22023',
  null,
  'credit_roles.code is immutable'
);

set local role authenticated;
do $$ begin perform set_config('request.jwt.claim.sub','a5000000-0000-4000-8000-000000000001',true); end $$;

create temporary table a5_ids(name text primary key, id uuid);
grant all on a5_ids to authenticated;

-- 预置 movie：actor + writer；保存只带 actor/director 作用域后 writer 仍在
select lives_ok(
  $$insert into a5_ids values ('movie', (public.admin_save_media(jsonb_build_object(
    'type','movie','title','A5 作用域电影','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credit_roles', jsonb_build_array('actor','director','writer'),
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','演员甲'),'role','actor','order',0),
      jsonb_build_object('person',jsonb_build_object('name','编剧乙'),'role','writer','order',0)
    )
  ))->>'id')::uuid)$$,
  'seed movie with actor and writer'
);

select lives_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'id',(select id from a5_ids where name='movie'),
    'type','movie','title','A5 作用域电影','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credit_roles', jsonb_build_array('actor','director'),
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','演员甲'),'role','actor','order',0),
      jsonb_build_object('person',jsonb_build_object('name','导演丙'),'role','director','order',0)
    )
  ))$$,
  'save movie with actor/director scope only'
);

select ok(
  exists (
    select 1 from public.media_credits mc
    join public.people p on p.id = mc.person_id
    where mc.media_item_id = (select id from a5_ids where name='movie')
      and mc.role = 'writer' and p.name = '编剧乙'
  ),
  'writer credit survives actor/director-scoped save'
);

-- tv_show host 不被默认作用域清掉
select lives_ok(
  $$insert into a5_ids values ('show', (public.admin_save_media(jsonb_build_object(
    'type','tv_show','title','A5 综艺','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credit_roles', jsonb_build_array('actor','director','host'),
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','主持丁'),'role','host','order',0)
    )
  ))->>'id')::uuid)$$,
  'seed tv_show with host'
);

select lives_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'id',(select id from a5_ids where name='show'),
    'type','tv_show','title','A5 综艺','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','演员戊'),'role','actor','order',0)
    )
  ))$$,
  'default form scope save on tv_show'
);

select ok(
  exists (
    select 1 from public.media_credits mc
    join public.people p on p.id = mc.person_id
    where mc.media_item_id = (select id from a5_ids where name='show')
      and mc.role = 'host' and p.name = '主持丁'
  ),
  'host credit survives default-scoped save'
);

-- 差量：两次相同 payload，id 不变；改 order／character 后 id 仍不变
create temporary table a5_credit_ids(label text primary key, credit_id uuid);
grant all on a5_credit_ids to authenticated;

select lives_ok(
  $$insert into a5_ids values ('stable', (public.admin_save_media(jsonb_build_object(
    'type','movie','title','A5 稳定 id','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','稳定演员'),'role','actor','character','角色一','order',0)
    )
  ))->>'id')::uuid)$$,
  'create movie for stable id test'
);

select lives_ok(
  $$insert into a5_credit_ids
    select 'first', id from public.media_credits
    where media_item_id = (select id from a5_ids where name='stable') and role='actor'$$,
  'capture first credit id'
);

select lives_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'id',(select id from a5_ids where name='stable'),
    'type','movie','title','A5 稳定 id','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','稳定演员'),'role','actor','character','角色一','order',0)
    )
  ))$$,
  'identical second save'
);

select is(
  (select id from public.media_credits
   where media_item_id = (select id from a5_ids where name='stable') and role='actor'),
  (select credit_id from a5_credit_ids where label='first'),
  'credit id unchanged after identical save'
);

select lives_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'id',(select id from a5_ids where name='stable'),
    'type','movie','title','A5 稳定 id','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','稳定演员'),'role','actor','character','角色二','order',3)
    )
  ))$$,
  'update order and character'
);

select is(
  (select id from public.media_credits
   where media_item_id = (select id from a5_ids where name='stable') and role='actor'),
  (select credit_id from a5_credit_ids where label='first'),
  'credit id unchanged after order/character update'
);

select is(
  (
    select (credit_order, character_name)
    from public.media_credits
    where media_item_id = (select id from a5_ids where name='stable') and role='actor'
  ),
  row(3, '角色二'::text),
  'order and character updated in place'
);

-- 移除一人只删那一行
select lives_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'id',(select id from a5_ids where name='movie'),
    'type','movie','title','A5 作用域电影','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credit_roles', jsonb_build_array('actor','director'),
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','导演丙'),'role','director','order',0)
    )
  ))$$,
  'remove actor from scoped payload'
);

select ok(
  not exists (
    select 1 from public.media_credits mc
    join public.people p on p.id = mc.person_id
    where mc.media_item_id = (select id from a5_ids where name='movie')
      and mc.role = 'actor' and p.name = '演员甲'
  )
  and exists (
    select 1 from public.media_credits mc
    join public.people p on p.id = mc.person_id
    where mc.media_item_id = (select id from a5_ids where name='movie')
      and mc.role = 'writer' and p.name = '编剧乙'
  ),
  'removing actor deletes only that scoped row; writer remains'
);

-- 重复 (person, role) → 22023 Duplicate credit
select throws_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'type','movie','title','重复演职','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','同人'),'role','actor','order',0),
      jsonb_build_object('person',jsonb_build_object('name','同人'),'role','actor','order',1)
    )
  ))$$,
  '22023',
  'Duplicate credit',
  'duplicate person+role in payload raises Duplicate credit'
);

-- 作用域外角色 → 22023
select throws_ok(
  $$select public.admin_save_media(jsonb_build_object(
    'type','movie','title','作用域外','status','want_to_watch',
    'genres','[]'::jsonb,'languages','[]'::jsonb,'regions','[]'::jsonb,'collections','[]'::jsonb,
    'credit_roles', jsonb_build_array('actor','director'),
    'credits', jsonb_build_array(
      jsonb_build_object('person',jsonb_build_object('name','编剧外'),'role','writer','order',0)
    )
  ))$$,
  '22023',
  'Credit role outside scope',
  'credit role outside scope is rejected'
);

-- 重复三元组插入 → 23505
select throws_ok(
  $$
  do $body$
  declare
    mid uuid := (select id from a5_ids where name='stable');
    pid uuid := (select person_id from public.media_credits where media_item_id = mid and role='actor' limit 1);
  begin
    insert into public.media_credits(media_item_id, person_id, role, credit_order)
    values (mid, pid, 'actor', 9);
  end
  $body$;
  $$,
  '23505',
  null,
  'duplicate media/person/role insert violates unique'
);

select finish();
rollback;
