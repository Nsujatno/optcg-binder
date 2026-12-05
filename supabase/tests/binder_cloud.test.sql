begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(4);

insert into auth.users (id, email)
values ('b1d30000-0000-4000-8000-000000000001', 'binder-copy-regression@example.invalid');

insert into storage.objects (bucket_id, name)
values ('binder-art', 'b1d30000-0000-4000-8000-000000000001/' || repeat('a', 64));

set local "request.jwt.claim.sub" = 'b1d30000-0000-4000-8000-000000000001';
set local role authenticated;

select is(
  public.mutate_binder(
    auth.uid(), 'test-copy', null, 'import', 'Guest Binder',
    '{"assets":[],"pages":[{"id":"page-one","placements":{},"artRegions":[]}]}'::jsonb
  ) #>> '{binder,revision}',
  '1',
  'copies a guest binder without artwork'
);

select is(
  public.mutate_binder(
    auth.uid(), 'test-art-copy', null, 'import', 'Guest Art Binder',
    jsonb_build_object(
      'assets', jsonb_build_array(jsonb_build_object('storageKey', repeat('a', 64))),
      'pages', jsonb_build_array(jsonb_build_object('id', 'page-one'))
    )
  ) #>> '{binder,revision}',
  '1',
  'copies a guest binder with a private artwork file'
);

select is(
  public.mutate_binder(
    auth.uid(), 'test-art-copy', null, 'import', 'Guest Art Binder',
    jsonb_build_object(
      'assets', jsonb_build_array(jsonb_build_object('storageKey', repeat('a', 64))),
      'pages', jsonb_build_array(jsonb_build_object('id', 'page-one'))
    )
  ) #>> '{binder,revision}',
  '1',
  'retrying the copy reuses the saved binder'
);

select is(
  public.mutate_binder(auth.uid(), 'test-art-copy', 1, 'delete', null, null) -> 'unusedKeys',
  jsonb_build_array(repeat('a', 64)),
  'deleting the only binder with this art returns the unreferenced storage key'
);

select * from finish();
rollback;
