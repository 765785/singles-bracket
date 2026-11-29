create table public.singles_auth_attempts (
  scope text primary key,
  started_at timestamptz not null,
  attempts integer not null
);
alter table public.singles_auth_attempts enable row level security;
revoke all on public.singles_auth_attempts from public, anon, authenticated;

create function public.singles_allow_auth_attempt(p_scope text) returns boolean
language sql security definer set search_path = '' as $$
  insert into public.singles_auth_attempts as current_attempts (scope, started_at, attempts)
  values (p_scope, now(), 1)
  on conflict (scope) do update
  set started_at = case when current_attempts.started_at <= now() - interval '5 minutes'
        then now() else current_attempts.started_at end,
      attempts = case when current_attempts.started_at <= now() - interval '5 minutes'
        then 1 else least(current_attempts.attempts + 1, 21) end
  returning current_attempts.attempts <= 20;
$$;
revoke all on function public.singles_allow_auth_attempt(text) from public, anon, authenticated;
grant execute on function public.singles_allow_auth_attempt(text) to service_role;
