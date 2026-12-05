create or replace function public.mutate_binder(
  expected_owner uuid, binder_id text, expected_revision integer,
  action text, binder_name text, binder_document jsonb
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  account_id uuid := auth.uid();
  saved public.binders;
  previous_keys text[];
  unused_keys text[];
begin
  if account_id is null or account_id is distinct from expected_owner then
    raise insufficient_privilege;
  end if;
  if action is null or action not in ('save', 'import', 'delete') then
    raise invalid_parameter_value;
  end if;

  -- Serialize reference updates and Storage deletes for this account.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(account_id::text, 0));
  select array_agg(asset.storage_key) into previous_keys from public.binder_assets as asset
    where asset.owner_id = account_id and asset.binder_id = mutate_binder.binder_id;
  select * into saved from public.binders as binder
    where binder.owner_id = account_id and binder.id = binder_id;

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
    delete from public.binders as binder where binder.owner_id = account_id and binder.id = binder_id;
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
        where object.bucket_id = 'binder-art' and object.name = account_id::text || '/' || (asset ->> 'storageKey')
      )
    ) then
      raise exception using errcode = '22023', message = 'A binder image has not been uploaded';
    end if;

    insert into public.binders as binder (owner_id, id, name, document)
      values (account_id, binder_id, binder_name, binder_document)
      on conflict (owner_id, id) do update set
        name = excluded.name, document = excluded.document, updated_at = now(), revision = binder.revision + 1
      returning * into saved;

    delete from public.binder_assets as asset
      where asset.owner_id = account_id and asset.binder_id = mutate_binder.binder_id;
    insert into public.binder_assets (owner_id, binder_id, storage_key)
      select distinct account_id, binder_id, asset ->> 'storageKey'
      from jsonb_array_elements(binder_document -> 'assets') as asset;
  end if;

  -- Include older abandoned uploads so an interrupted upload can be retried before cleanup.
  select coalesce(array_agg(candidate.key), '{}') into unused_keys from (
    select split_part(object.name, '/', 2) as key from storage.objects as object
    where object.bucket_id = 'binder-art'
      and object.name like account_id::text || '/%'
      and (split_part(object.name, '/', 2) = any(previous_keys) or object.created_at < now() - interval '1 day')
      and not exists (
        select 1 from public.binder_assets as asset
        where asset.owner_id = account_id and asset.storage_key = split_part(object.name, '/', 2)
      )
    limit 100
  ) as candidate;

  return jsonb_build_object('binder', case when action <> 'delete' then to_jsonb(saved) end, 'unusedKeys', unused_keys);
end;
$$;
