create table public.singles_bracket (
  id integer primary key check (id = 1),
  revision integer not null default 0 check (revision >= 0),
  groups jsonb not null,
  "drawnAt" timestamptz
);
alter table public.singles_bracket enable row level security;
revoke all on public.singles_bracket from public, anon, authenticated;
grant select, update on public.singles_bracket to service_role;

insert into public.singles_bracket (id, groups) values (
  1, '{"men":{"slots":[],"results":{}},"women":{"slots":[],"results":{}}}'
);
