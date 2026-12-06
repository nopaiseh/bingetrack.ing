-- A5 media_credits 独立 uuid 主键 + A4 收尾（字典护栏、差量 admin_replace_credits、admin_save_media）。
-- 与 A5 §4 / A4 §3 同文件、单事务；合并即经 Supabase GitHub 集成自动上 prod。
-- media_credits 规模约两千行级，加列重写与换主键预期秒级。

-- ---------------------------------------------------------------------------
-- A5：独立主键；原三元组降级为 UNIQUE（ON CONFLICT 目标不变）
-- ---------------------------------------------------------------------------
alter table public.media_credits
  add column id uuid not null default gen_random_uuid();

create unique index media_credits_media_person_role_key
  on public.media_credits (media_item_id, person_id, role);

alter table public.media_credits drop constraint media_credits_pkey;

alter table public.media_credits
  add constraint media_credits_media_person_role_key
  unique using index media_credits_media_person_role_key;

alter table public.media_credits
  add constraint media_credits_pkey primary key (id);

comment on column public.media_credits.id is
  '演职条目独立主键；admin_replace_credits 差量保存时保持不变。业务唯一性见 media_credits_media_person_role_key。';

-- ---------------------------------------------------------------------------
-- A4-R4：credit_roles.code 不可改
-- ---------------------------------------------------------------------------
create or replace function public.credit_roles_code_immutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.code is distinct from old.code then
    raise exception 'credit_roles.code is immutable' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists credit_roles_code_immutable on public.credit_roles;
create trigger credit_roles_code_immutable
  before update of code on public.credit_roles
  for each row execute function public.credit_roles_code_immutable();

revoke all on function public.credit_roles_code_immutable() from public, anon, authenticated;

comment on function public.credit_roles_code_immutable() is
  '拒绝 UPDATE OF credit_roles.code；FK 无 ON UPDATE CASCADE，改 code 本会撞外键，本触发器给出明确错误。';

-- ---------------------------------------------------------------------------
-- A4-R2：按角色作用域差量保存演职表
-- ---------------------------------------------------------------------------
create or replace function public.admin_replace_credits(
  p_media_id uuid,
  p_credits jsonb,
  p_roles text[] default null
) returns uuid[]
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item_type public.media_type;
  scope text[];
  affected uuid[] := '{}';
  credit_entry jsonb;
  credit_role text;
  credit_order integer;
  role_row record;
  item_character text;
  person_obj jsonb;
  person_alt text;
  item_name text;
  chosen_person uuid;
  related_id uuid;
begin
  if not public.is_site_owner() then
    raise insufficient_privilege;
  end if;

  select type into item_type from public.media_items where id = p_media_id;
  if not found then
    raise exception 'Media not found' using errcode = 'P0002';
  end if;

  if jsonb_typeof(p_credits) is distinct from 'array' then
    raise exception 'Invalid credits' using errcode = '22023';
  end if;

  scope := coalesce(
    p_roles,
    array(select code from public.credit_roles where item_type = any(allowed_types) order by code)
  );

  -- 每角色最多 300 条（与旧 actors／directors 等分字段上限一致）
  if exists (
    select 1
    from jsonb_array_elements(p_credits) c
    group by nullif(btrim(c->>'role'), '')
    having count(*) > 300
  ) then
    raise exception 'Invalid credits' using errcode = '22023';
  end if;

  -- 同事务多次调用（专辑曲目循环）复用临时表；避免 IF NOT EXISTS 的 NOTICE
  if to_regclass('pg_temp.admin_replace_credits_incoming') is null then
    create temporary table admin_replace_credits_incoming (
      person_id uuid not null,
      role text not null,
      credit_order integer,
      character_name text
    ) on commit drop;
  else
    truncate admin_replace_credits_incoming;
  end if;

  for credit_entry in select value from jsonb_array_elements(p_credits) loop
    if jsonb_typeof(credit_entry) is distinct from 'object' then
      raise exception 'Invalid credit entry' using errcode = '22023';
    end if;

    credit_role := nullif(btrim(credit_entry->>'role'), '');
    if credit_role is null then
      raise exception 'Invalid credit role' using errcode = '22023';
    end if;

    select * into role_row from public.credit_roles where code = credit_role;
    if not found then
      raise exception 'Unknown credit role' using errcode = '22023';
    end if;
    if not (item_type = any(role_row.allowed_types)) then
      raise exception 'Credit role not allowed for media type' using errcode = '22023';
    end if;

    if not (credit_role = any(scope)) then
      raise exception 'Credit role outside scope' using errcode = '22023';
    end if;

    item_character := nullif(btrim(credit_entry->>'character'), '');
    if item_character is not null and not role_row.allows_character then
      raise exception 'character not allowed for role' using errcode = '22023';
    end if;
    if length(item_character) > 200 then
      raise exception 'Invalid character' using errcode = '22023';
    end if;

    begin
      credit_order := coalesce((credit_entry->>'order')::integer, 0);
    exception when others then
      raise exception 'Invalid credit order' using errcode = '22023';
    end;
    if credit_order < 0 then
      raise exception 'Invalid credit order' using errcode = '22023';
    end if;

    person_obj := credit_entry->'person';
    if jsonb_typeof(person_obj) is distinct from 'object' then
      raise exception 'Invalid credit person' using errcode = '22023';
    end if;

    if nullif(person_obj->>'id', '') is not null then
      if person_obj->>'id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Invalid person id' using errcode = '22023';
      end if;
      chosen_person := (person_obj->>'id')::uuid;
      select id into related_id from public.people where id = chosen_person;
      if not found then
        raise exception 'Person not found' using errcode = 'P0002';
      end if;
    else
      item_name := btrim(coalesce(person_obj->>'name', ''));
      person_alt := nullif(btrim(coalesce(person_obj->>'alternate_name', '')), '');
      if item_name is null or item_name = '' or length(item_name) > 200
         or length(person_alt) > 200 then
        raise exception 'Invalid person name' using errcode = '22023';
      end if;
      insert into public.people(name, alternate_name) values(item_name, person_alt)
      on conflict(name, alternate_name) do update set name = excluded.name
      returning id into related_id;
    end if;

    if exists (
      select 1 from admin_replace_credits_incoming i
      where i.person_id = related_id and i.role = credit_role
    ) then
      raise exception 'Duplicate credit' using errcode = '22023';
    end if;

    insert into admin_replace_credits_incoming(person_id, role, credit_order, character_name)
    values (related_id, credit_role, credit_order, item_character);
  end loop;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into affected
  from (
    select person_id as x
    from public.media_credits
    where media_item_id = p_media_id and role = any(scope)
    union
    select person_id from admin_replace_credits_incoming
  ) s;

  delete from public.media_credits mc
  where mc.media_item_id = p_media_id
    and mc.role = any(scope)
    and not exists (
      select 1
      from admin_replace_credits_incoming i
      where i.person_id = mc.person_id and i.role = mc.role
    );

  insert into public.media_credits(media_item_id, person_id, role, credit_order, character_name)
  select p_media_id, i.person_id, i.role, i.credit_order, i.character_name
  from admin_replace_credits_incoming i
  on conflict (media_item_id, person_id, role) do update
    set credit_order = excluded.credit_order,
        character_name = excluded.character_name
  where (public.media_credits.credit_order, public.media_credits.character_name)
        is distinct from (excluded.credit_order, excluded.character_name);

  return affected;
end;
$$;

comment on function public.admin_replace_credits(uuid, jsonb, text[]) is
  '站长按角色作用域差量保存演职表：作用域外角色不动；按 (media,person,role) 比对，保留行 id。返回受影响 person_id。';

-- SECURITY INVOKER：admin_save_media 以 authenticated 身份调用本函数，必须授予 EXECUTE。
-- 函数内仍校验 is_site_owner()；不授予 anon／PUBLIC。
revoke all on function public.admin_replace_credits(uuid, jsonb, text[]) from public, anon;
grant execute on function public.admin_replace_credits(uuid, jsonb, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- admin_save_media：改为调用 admin_replace_credits；credit_roles 缺省 = 表单管理角色
-- ---------------------------------------------------------------------------
create or replace function public.admin_save_media(p_data jsonb) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  item_id uuid := nullif(p_data->>'id', '')::uuid;
  item_type public.media_type := (p_data->>'type')::public.media_type;
  parent_id uuid := nullif(p_data->>'parent_id', '')::uuid;
  previous_parent_id uuid := nullif(p_data->>'previous_parent_id', '')::uuid;
  item_number integer := (p_data->>'number')::integer;
  -- disc_number：显式传入用传入值；未传（null）时编辑保留原盘号，新建默认 1。
  disc_no integer := nullif(p_data->>'disc_number', '')::integer;
  old_type public.media_type;
  target text;
  link_table text;
  key_column text;
  field text;
  entry jsonb;
  item_name text;
  item_character text;
  chosen_person uuid;
  related_id uuid;
  position integer;
  related_limit integer;
  rating_value numeric := (p_data->>'rating')::numeric;
  runtime_value numeric := (p_data->>'runtime')::numeric;
  runtime_ok boolean;
  album_label text;
  release_kind_text text;
  release_kind_value public.album_release_kind;
  related_fields text[];
  status_text text := coalesce(p_data->>'status', '');
  page_count_value integer;
  publisher_value text;
  isbn_value text;
  author_names text[] := '{}';
  duplicate_id uuid;
  credit_entry jsonb;
  credit_role text;
  credit_order integer;
  role_row record;
  person_obj jsonb;
  person_alt text;
  affected uuid[] := '{}';
  credit_scope text[];
  credit_affected uuid[];
  old_person uuid;
  link_album boolean;
  old_album_ids uuid[] := '{}';
begin
  if not public.is_site_owner() then raise insufficient_privilege; end if;
  perform pg_catalog.pg_advisory_xact_lock(73489126);

  if item_type is null
    or item_type not in ('movie','tv_show','tv_season','tv_episode','album','music','book')
    or nullif(btrim(p_data->>'title'), '') is null
    or length(p_data->>'title') > 300 then
    raise exception 'Invalid media input' using errcode = '22023';
  end if;

  -- 拒绝旧版角色字段，强制走 credits[]
  if p_data ? 'actors' or p_data ? 'directors' or p_data ? 'artists'
     or p_data ? 'lyricists' or p_data ? 'composers' or p_data ? 'authors' then
    raise exception 'Legacy credit fields are not supported; use credits[]' using errcode = '22023';
  end if;

  if item_type = 'book' then
    if status_text not in ('watched','want_to_watch','in_progress') then
      raise exception 'Invalid media input' using errcode = '22023';
    end if;
  elsif status_text not in ('watched','want_to_watch') then
    raise exception 'Invalid media input' using errcode = '22023';
  end if;

  if rating_value is not null
    and (rating_value < 0 or rating_value > 10 or rating_value <> round(rating_value, 1)) then
    raise exception 'Invalid numeric input' using errcode = '22023';
  end if;

  if item_type = 'music' then
    runtime_ok := runtime_value is null
      or (runtime_value >= 1 and runtime_value <= 7200 and runtime_value = trunc(runtime_value));
  elsif item_type = 'book' then
    runtime_ok := runtime_value is null;
  else
    runtime_ok := runtime_value is null
      or (runtime_value >= 0 and runtime_value <= 100000);
  end if;
  if not runtime_ok then
    raise exception 'Invalid numeric input' using errcode = '22023';
  end if;

  if item_type in ('tv_season','tv_episode') then
    if parent_id is null or item_number is null or item_number < 0 or item_number > 100000 or parent_id = item_id then
      raise exception 'Invalid parent or number' using errcode = '22023';
    end if;
    if item_type = 'tv_season' and not exists(
      select 1 from public.media_items where id = parent_id and type = 'tv_show'::public.media_type
    ) then
      raise exception 'Show not found' using errcode = 'P0002';
    end if;
    if item_type = 'tv_episode' and not exists(
      select 1 from public.tv_seasons s
      join public.media_items m on m.id = s.id
      where s.id = parent_id and m.type = 'tv_season'::public.media_type
    ) then
      raise exception 'Season not found' using errcode = 'P0002';
    end if;
  end if;

  -- 曲目：可独立；若带 parent_id 则写入 album_tracks（须同时给 number）
  link_album := false;
  if item_type = 'music' then
    if parent_id is not null or item_number is not null then
      if parent_id is null or item_number is null or item_number < 0 or item_number > 100000 or parent_id = item_id then
        raise exception 'Invalid parent or number' using errcode = '22023';
      end if;
      -- 未传 disc_number：优先取 previous_parent（挪专辑）或当前 parent 上原盘号；新建默认 1
      if disc_no is null and item_id is not null then
        select at.disc_number into disc_no
        from public.album_tracks at
        where at.song_id = item_id
          and at.album_id = coalesce(previous_parent_id, parent_id);
      end if;
      disc_no := coalesce(disc_no, 1);
      if disc_no < 1 or disc_no > 100 then
        raise exception 'Invalid disc_number' using errcode = '22023';
      end if;
      if not exists(
        select 1 from public.media_items where id = parent_id and type = 'album'::public.media_type
      ) then
        raise exception 'Album not found' using errcode = 'P0002';
      end if;
      link_album := true;
    end if;
  end if;

  if item_type = 'album' then
    album_label := nullif(btrim(coalesce(p_data->>'label', '')), '');
    if album_label is not null and length(album_label) > 200 then
      raise exception 'Invalid label' using errcode = '22023';
    end if;
    release_kind_text := coalesce(nullif(btrim(p_data->>'release_kind'), ''), 'album');
    begin
      release_kind_value := release_kind_text::public.album_release_kind;
    exception when others then
      raise exception 'Invalid release_kind' using errcode = '22023';
    end;
  end if;

  if item_type = 'book' then
    if p_data ? 'page_count' and nullif(p_data->>'page_count', '') is not null then
      begin
        page_count_value := (p_data->>'page_count')::integer;
      exception when others then
        raise exception 'Invalid page_count' using errcode = '22023';
      end;
      if page_count_value < 1 or page_count_value > 20000 then
        raise exception 'Invalid page_count' using errcode = '22023';
      end if;
    else
      page_count_value := null;
    end if;
    publisher_value := nullif(btrim(coalesce(p_data->>'publisher', '')), '');
    if publisher_value is not null and length(publisher_value) > 200 then
      raise exception 'Invalid publisher' using errcode = '22023';
    end if;
    isbn_value := nullif(public.normalize_book_isbn(coalesce(p_data->>'isbn', '')), '');
    if isbn_value is not null and isbn_value !~ '^(?:[0-9]{9}[0-9X]|[0-9]{13})$' then
      raise exception 'Invalid isbn' using errcode = '22023';
    end if;
  end if;

  if item_id is null then
    insert into public.media_items(type,title,alternate_title,summary,cover_url,release_date,runtime)
    values(
      item_type,
      btrim(p_data->>'title'),
      nullif(p_data->>'alternate_title',''),
      nullif(p_data->>'summary',''),
      case when item_type in ('music','tv_season','tv_episode') then null else nullif(p_data->>'cover_url','') end,
      nullif(p_data->>'release_date','')::date,
      runtime_value
    )
    returning id into item_id;
  else
    select type into old_type from public.media_items where id = item_id for update;
    if not found then raise exception 'Media not found' using errcode = 'P0002'; end if;
    if old_type <> item_type then raise exception 'Cannot change media type' using errcode = '22023'; end if;
    update public.media_items set
      title = btrim(p_data->>'title'),
      alternate_title = nullif(p_data->>'alternate_title',''),
      summary = nullif(p_data->>'summary',''),
      cover_url = case when item_type in ('music','tv_season','tv_episode') then null else nullif(p_data->>'cover_url','') end,
      release_date = nullif(p_data->>'release_date','')::date,
      runtime = runtime_value
    where id = item_id;
  end if;

  if item_type = 'tv_season' then
    insert into public.tv_seasons(id,series_id,season_number) values(item_id,parent_id,item_number)
    on conflict(id) do update set series_id = excluded.series_id, season_number = excluded.season_number;
  elsif item_type = 'tv_episode' then
    insert into public.tv_episodes(id,season_id,episode_number) values(item_id,parent_id,item_number)
    on conflict(id) do update set season_id = excluded.season_id, episode_number = excluded.episode_number;
  elsif item_type = 'album' then
    insert into public.music_albums(media_item_id, label, release_kind)
    values(item_id, album_label, release_kind_value)
    on conflict(media_item_id) do update set label = excluded.label, release_kind = excluded.release_kind;
  elsif item_type = 'music' then
    insert into public.music(media_item_id) values(item_id)
    on conflict(media_item_id) do nothing;
    if link_album then
      -- 表单单父级语义：仅当 previous_parent_id 与新 parent 不同时，删除那一条旧关联；
      -- 其它专辑关联（共用歌）保持不变。仅改标题／评分且 previous=parent 时不删任何关联。
      -- 多专辑挂载请走 admin_save_album_with_tracks 引用已有 song id。
      if previous_parent_id is not null
         and previous_parent_id is distinct from parent_id then
        delete from public.album_tracks
        where song_id = item_id
          and album_id = previous_parent_id;
        old_album_ids := array[previous_parent_id];
      end if;

      delete from public.album_tracks where album_id = parent_id and song_id = item_id;
      -- 曲位已被其它歌占用则拒绝（保留 23505，与旧 music.album_id/track_number 唯一约束一致）
      if exists (
        select 1 from public.album_tracks
        where album_id = parent_id
          and disc_number = disc_no
          and track_number = item_number
          and song_id is distinct from item_id
      ) then
        raise exception 'duplicate key value violates unique constraint'
          using errcode = '23505';
      end if;
      insert into public.album_tracks(album_id, song_id, disc_number, track_number)
      values(parent_id, item_id, disc_no, item_number)
      on conflict on constraint album_tracks_pkey do update
        set song_id = excluded.song_id;
      update public.music_albums a
      set track_count = (select count(*)::integer from public.album_tracks t where t.album_id = a.media_item_id)
      where a.media_item_id = parent_id
         or a.media_item_id = any(old_album_ids);
    end if;
  elsif item_type = 'book' then
    insert into public.books(media_item_id, page_count, publisher, isbn)
    values(item_id, page_count_value, publisher_value, isbn_value)
    on conflict(media_item_id) do update set
      page_count = excluded.page_count,
      publisher = excluded.publisher,
      isbn = excluded.isbn;
  end if;

  if item_type in ('movie','tv_episode','music','book') then
    insert into public.tracking(media_item_id,status,rating)
    values(item_id,status_text::public.tracking_status,rating_value)
    on conflict(media_item_id) do update set status = excluded.status, rating = excluded.rating;
  end if;

  if item_type = 'album' then
    related_fields := array['genres','regions'];
  elsif item_type = 'music' then
    related_fields := array['genres','languages'];
    if jsonb_typeof(p_data->'genres') = 'array'
      and jsonb_array_length(p_data->'genres') > 2 then
      raise exception 'Music tracks allow at most 2 genres' using errcode = '22023';
    end if;
  elsif item_type = 'book' then
    related_fields := array['genres','languages','regions'];
  else
    related_fields := array['genres','languages','regions'];
  end if;

  foreach field in array related_fields loop
    related_limit := 100;
    if jsonb_typeof(p_data->field) is distinct from 'array'
      or jsonb_array_length(p_data->field) > related_limit then
      raise exception 'Invalid related names' using errcode = '22023';
    end if;
    case field
      when 'genres' then target := 'genres'; link_table := 'media_genres'; key_column := 'genre_id';
      when 'languages' then target := 'languages'; link_table := 'media_languages'; key_column := 'language_id';
      else target := 'regions'; link_table := 'media_regions'; key_column := 'region_id';
    end case;
    execute format('delete from public.%I where media_item_id=$1', link_table) using item_id;
    for entry in select value from jsonb_array_elements(p_data->field) loop
      if jsonb_typeof(entry) = 'string' then
        item_name := btrim(entry #>> '{}');
      else
        raise exception 'Invalid related name' using errcode = '22023';
      end if;
      if item_name is null or item_name = '' or length(item_name) > 200 then
        raise exception 'Invalid related name' using errcode = '22023';
      end if;
      execute format(
        'insert into public.%I(name) values($1) on conflict(name) do update set name=excluded.name returning id',
        target
      ) into related_id using item_name;
      execute format(
        'insert into public.%I(media_item_id,%I) values($1,$2) on conflict do nothing',
        link_table, key_column
      ) using item_id, related_id;
    end loop;
  end loop;

  -- credits：作用域差量保存（A4 admin_replace_credits）；缺省 = 表单管理角色，非全字典
  credit_scope := case item_type
    when 'movie'::public.media_type then array['actor','director']
    when 'tv_show'::public.media_type then array['actor','director']
    when 'tv_season'::public.media_type then '{}'::text[]
    when 'tv_episode'::public.media_type then '{}'::text[]
    when 'album'::public.media_type then array['artist','producer']
    when 'music'::public.media_type then array['artist','composer','lyricist','arranger','producer','featured']
    when 'book'::public.media_type then array['author']
  end;

  if p_data ? 'credit_roles' then
    if jsonb_typeof(p_data->'credit_roles') is distinct from 'array' then
      raise exception 'Invalid credit_roles' using errcode = '22023';
    end if;
    select coalesce(array_agg(v), '{}'::text[])
    into credit_scope
    from (
      select nullif(btrim(x), '') as v
      from jsonb_array_elements_text(p_data->'credit_roles') as t(x)
    ) s
    where v is not null;
  end if;

  credit_affected := public.admin_replace_credits(item_id, p_data->'credits', credit_scope);
  affected := affected || credit_affected;

  if item_type = 'book' then
    select coalesce(array_agg(p.name order by mc.credit_order nulls last, p.name, p.id), '{}'::text[])
    into author_names
    from public.media_credits mc
    join public.people p on p.id = mc.person_id
    where mc.media_item_id = item_id and mc.role = 'author';

    duplicate_id := public.find_book_by_title_and_authors(
      btrim(p_data->>'title'), author_names, item_id
    );
    if duplicate_id is not null then
      raise exception 'Duplicate book title and authors' using errcode = '23505';
    end if;
  end if;

  select coalesce(array_agg(distinct x order by x), '{}'::uuid[])
  into affected
  from unnest(affected) as x;

  return jsonb_build_object(
    'id', item_id,
    'affected_person_ids', to_jsonb(affected)
  );
end $$;

comment on function public.admin_save_media(jsonb) is
  '站长原子保存媒体。credits + 可选 credit_roles（作用域）；缺省按表单管理角色差量替换。返回 {id,affected_person_ids}。不再接受 actors／directors 等旧字段。music 可无专辑；带 parent_id+number 时写入 album_tracks。';

revoke all on function public.admin_save_media(jsonb) from public, anon;
grant execute on function public.admin_save_media(jsonb) to authenticated;
