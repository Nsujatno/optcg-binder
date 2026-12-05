create table public.account_onboarding (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text check (source in ('google_search', 'tiktok', 'instagram', 'twitter', 'other')),
  intent text check (intent in ('collection', 'binders', 'ranked_matchups')),
  completed_at timestamptz,
  check ((source is null) = (intent is null))
);

alter table public.account_onboarding enable row level security;
revoke all on public.account_onboarding from public, anon, authenticated;
grant select on public.account_onboarding to authenticated;
grant update (source, intent, completed_at) on public.account_onboarding to authenticated;

create policy "Read own onboarding" on public.account_onboarding for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Complete own onboarding" on public.account_onboarding for update to authenticated
  using (user_id = (select auth.uid()) and completed_at is null)
  with check (user_id = (select auth.uid()) and completed_at is not null);

create function public.create_account_onboarding()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.account_onboarding (user_id) values (new.id);
  return new;
end;
$$;

revoke all on function public.create_account_onboarding() from public, anon, authenticated;

create trigger create_account_onboarding
  after insert on auth.users
  for each row execute function public.create_account_onboarding();
