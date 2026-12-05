alter table public.account_onboarding
  add column signup_analytics_pending boolean not null default false;

-- Returning accounts already in this table should never count as new activations.
alter table public.account_onboarding
  alter column signup_analytics_pending set default true;

create function public.claim_signup_analytics()
returns text language plpgsql security definer set search_path = '' as $$
declare
  provider text := auth.jwt() -> 'app_metadata' ->> 'provider';
begin
  update public.account_onboarding
  set signup_analytics_pending = false
  where user_id = (select auth.uid()) and signup_analytics_pending;

  if found then
    return case when provider in ('email', 'google') then provider else 'unknown' end;
  end if;
  return null;
end;
$$;

revoke all on function public.claim_signup_analytics() from public, anon;
grant execute on function public.claim_signup_analytics() to authenticated;
