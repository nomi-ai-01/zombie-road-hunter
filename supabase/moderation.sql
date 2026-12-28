alter table public.scores add column if not exists ref uuid not null default gen_random_uuid();
alter table public.scores add column if not exists hidden boolean not null default false;

create table if not exists public.reports (
  ref uuid not null,
  reporter uuid not null,
  name text not null,
  created_at timestamptz not null default now(),
  primary key (ref, reporter)
);
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

create or replace function public.top_scores_v2()
returns table (ref uuid, name text, score int)
language sql stable security definer set search_path = '' as $$
  select s.ref, s.name, s.score from public.scores s where not s.hidden order by s.score desc, s.updated_at limit 20;
$$;

create or replace function public.report_score(p_reporter uuid, p_ref uuid)
returns void language sql security definer set search_path = '' as $$
  insert into public.reports (ref, reporter, name)
  select s.ref, p_reporter, s.name from public.scores s where s.ref = p_ref
  on conflict do nothing;
$$;

revoke all on function public.top_scores_v2() from public;
revoke all on function public.report_score(uuid, uuid) from public;
grant execute on function public.top_scores_v2() to anon;
grant execute on function public.report_score(uuid, uuid) to anon;
