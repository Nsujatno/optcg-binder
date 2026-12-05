create table public.binders (
  owner_id uuid not null references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 1 and 180),
  name text not null check (char_length(trim(name)) > 0),
  document jsonb not null check (jsonb_typeof(document) = 'object'),
  revision integer not null default 1 check (revision > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (owner_id, id)
);

-- One reference per binder and file. A duplicate can reference the same file.
create table public.binder_assets (
  owner_id uuid not null,
  binder_id text not null,
  storage_key text not null check (storage_key ~ '^[0-9a-f]{64}$'),
  primary key (owner_id, binder_id, storage_key),
  foreign key (owner_id, binder_id) references public.binders (owner_id, id) on delete cascade
);

create index binder_assets_by_file on public.binder_assets (owner_id, storage_key);

alter table public.binders enable row level security;
alter table public.binder_assets enable row level security;
revoke all on public.binders, public.binder_assets from public, anon, authenticated;
grant select on public.binders to authenticated;

create policy "Read own binders" on public.binders for select to authenticated
  using (owner_id = (select auth.uid()));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('binder-art', 'binder-art', false, 52428800, array[
  'image/png', 'image/apng', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif', 'image/bmp', 'image/x-icon', 'image/vnd.microsoft.icon'
]);

create policy "Read own binder art" on storage.objects for select to authenticated
  using (bucket_id = 'binder-art' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}$'));

create policy "Upload own binder art" on storage.objects for insert to authenticated
  with check (bucket_id = 'binder-art' and name ~ ('^' || (select auth.uid())::text || '/[0-9a-f]{64}$'));

create function public.can_delete_binder_art(object_name text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
begin
  if owner is null or object_name !~ ('^' || owner::text || '/[0-9a-f]{64}$') then
    return false;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 0));
  return not exists (
    select 1 from public.binder_assets
    where owner_id = owner and storage_key = split_part(object_name, '/', 2)
  );
end;
$$;

revoke all on function public.can_delete_binder_art(text) from public, anon;
grant execute on function public.can_delete_binder_art(text) to authenticated;

create policy "Delete unreferenced own binder art" on storage.objects for delete to authenticated
  using (bucket_id = 'binder-art' and public.can_delete_binder_art(name));

create function public.mutate_binder(
  expected_owner uuid, binder_id text, expected_revision integer,
  action text, binder_name text, binder_document jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := auth.uid();
  saved public.binders;
  previous_keys text[];
  unused_keys text[];
begin
  if owner is null or owner is distinct from expected_owner then
    raise insufficient_privilege;
  end if;
  if action is null or action not in ('save', 'import', 'delete') then
    raise invalid_parameter_value;
  end if;

  -- Serialize reference updates and Storage deletes for this account.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner::text, 0));
  select array_agg(asset.storage_key) into previous_keys from public.binder_assets as asset
    where asset.owner_id = owner and asset.binder_id = mutate_binder.binder_id;
  select * into saved from public.binders as binder
    where binder.owner_id = owner and binder.id = binder_id;

  if action = 'import' and found then
    return jsonb_build_object('binder', to_jsonb(saved));
  end if;

  if saved.revision is distinct from expected_revision then
    -- A response may have been lost after the exact change committed.
    if action = 'save' and saved.name = binder_name and saved.document = binder_document then
      return jsonb_build_object('binder', to_jsonb(saved));
    end if;
    if action = 'delete' and saved.revision is null then
      return '{}'::jsonb;
    end if;
    return jsonb_build_object('conflict', true);
  end if;

  if action = 'delete' then
    delete from public.binders as binder where binder.owner_id = owner and binder.id = binder_id;
  else
    if jsonb_typeof(binder_document -> 'assets') is distinct from 'array'
      or jsonb_typeof(binder_document -> 'pages') is distinct from 'array'
      or jsonb_array_length(binder_document -> 'pages') = 0 then
      raise invalid_parameter_value;
    end if;
    if exists (
      select 1 from jsonb_array_elements(binder_document -> 'assets') as asset
      where coalesce(asset ->> 'storageKey', '') !~ '^[0-9a-f]{64}$' or not exists (
        select 1 from storage.objects as object
        where object.bucket_id = 'binder-art' and object.name = owner::text || '/' || (asset ->> 'storageKey')
      )
    ) then
      raise exception using errcode = '22023', message = 'A binder image has not been uploaded';
    end if;

    insert into public.binders as binder (owner_id, id, name, document)
      values (owner, binder_id, binder_name, binder_document)
      on conflict (owner_id, id) do update set
        name = excluded.name, document = excluded.document, updated_at = now(), revision = binder.revision + 1
      returning * into saved;

    delete from public.binder_assets as asset
      where asset.owner_id = owner and asset.binder_id = mutate_binder.binder_id;
    insert into public.binder_assets (owner_id, binder_id, storage_key)
      select distinct owner, binder_id, asset ->> 'storageKey'
      from jsonb_array_elements(binder_document -> 'assets') as asset;
  end if;

  -- Include older abandoned uploads so an interrupted upload can be retried before cleanup.
  select coalesce(array_agg(candidate.key), '{}') into unused_keys from (
    select split_part(object.name, '/', 2) as key from storage.objects as object
    where object.bucket_id = 'binder-art'
      and object.name like owner::text || '/%'
      and (split_part(object.name, '/', 2) = any(previous_keys) or object.created_at < now() - interval '1 day')
      and not exists (
        select 1 from public.binder_assets as asset
        where asset.owner_id = owner and asset.storage_key = split_part(object.name, '/', 2)
      )
    limit 100
  ) as candidate;

  return jsonb_build_object('binder', case when action <> 'delete' then to_jsonb(saved) end, 'unusedKeys', unused_keys);
end;
$$;

revoke all on function public.mutate_binder(uuid, text, integer, text, text, jsonb) from public, anon;
grant execute on function public.mutate_binder(uuid, text, integer, text, text, jsonb) to authenticated;
