-- Skillexp cloud schema. The app does not use it yet: it is the prepared target for cloud sync.
-- Every table belongs to one user, and row level security lets nobody else read or write it.
-- Child tables carry user_id and point at (user_id, id), so a row can never hang under another person's map.

create type public.skill_tier as enum ('core', 'recommended', 'optional');
create type public.skill_source as enum ('library', 'ai', 'document', 'user');
create type public.evidence_kind as enum ('project', 'exam', 'certificate', 'link', 'experience');
create type public.activity_kind as enum ('complete', 'reopen', 'practice', 'review', 'learn', 'chest', 'create', 'expand', 'evidence');

create table public.skill_maps (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null check (length(id) between 1 and 64),
  title jsonb not null,
  domain text not null default 'general' check (domain in ('web', 'code', 'language', 'music', 'art', 'general')),
  levels jsonb not null check (jsonb_typeof(levels) = 'array' and jsonb_array_length(levels) between 1 and 12),
  source public.skill_source not null,
  lang text not null check (lang in ('az', 'en', 'tr')),
  goal text check (length(goal) <= 500),
  known text check (length(known) <= 3000),
  weekly_hours smallint check (weekly_hours between 1 and 80),
  due_on date,
  open_level smallint check (open_level >= 0),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- One canonical parent per skill; the root is the only row without a parent.
create table public.skill_nodes (
  user_id uuid not null default auth.uid(),
  map_id text not null,
  id text not null check (length(id) between 1 and 64),
  parent_id text,
  title jsonb not null,
  summary jsonb,
  objectives jsonb not null default '[]',
  practices jsonb not null default '[]',
  tier public.skill_tier not null default 'core',
  level smallint not null default 0 check (level between 0 and 11),
  hours_min real not null check (hours_min >= 0),
  hours_max real not null,
  position integer not null default 0,
  leaf boolean not null default false,
  source public.skill_source not null,
  primary key (user_id, map_id, id),
  foreign key (user_id, map_id) references public.skill_maps (user_id, id) on delete cascade,
  foreign key (user_id, map_id, parent_id) references public.skill_nodes (user_id, map_id, id) on delete cascade deferrable initially deferred,
  check (parent_id is distinct from id),
  check (hours_max >= hours_min)
);
create unique index skill_nodes_one_root on public.skill_nodes (user_id, map_id) where parent_id is null;
create index skill_nodes_parent on public.skill_nodes (user_id, map_id, parent_id);

create table public.skill_prerequisites (
  user_id uuid not null default auth.uid(),
  map_id text not null,
  node_id text not null,
  requires_id text not null,
  primary key (user_id, map_id, node_id, requires_id),
  foreign key (user_id, map_id, node_id) references public.skill_nodes (user_id, map_id, id) on delete cascade,
  foreign key (user_id, map_id, requires_id) references public.skill_nodes (user_id, map_id, id) on delete cascade,
  check (node_id <> requires_id)
);
create index skill_prerequisites_requires on public.skill_prerequisites (user_id, map_id, requires_id);

create table public.skill_progress (
  user_id uuid not null default auth.uid(),
  map_id text not null,
  node_id text not null,
  learned smallint not null default 0 check (learned between 0 and 90),
  known boolean not null default false,
  self_level smallint check (self_level between 0 and 6),
  note text check (length(note) <= 20000),
  reviews integer not null default 0 check (reviews >= 0),
  started_at timestamptz,
  practiced_at timestamptz,
  completed_at timestamptz,
  reviewed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, map_id, node_id),
  foreign key (user_id, map_id, node_id) references public.skill_nodes (user_id, map_id, id) on delete cascade
);

create table public.skill_evidence (
  user_id uuid not null default auth.uid(),
  id text not null,
  map_id text not null,
  node_id text not null,
  kind public.evidence_kind not null,
  text text not null check (length(text) between 1 and 300),
  url text check (url ~* '^https?://' and length(url) <= 500),
  created_at timestamptz not null default now(),
  primary key (user_id, id),
  foreign key (user_id, map_id, node_id) references public.skill_nodes (user_id, map_id, id) on delete cascade
);
create index skill_evidence_node on public.skill_evidence (user_id, map_id, node_id);

-- XP history. No foreign key to the map: deleting a map must not take away what was earned.
create table public.activity_events (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  at timestamptz not null default now(),
  kind public.activity_kind not null,
  map_id text not null,
  node_id text not null,
  xp integer not null default 0 check (xp between -1000 and 1000),
  primary key (user_id, id)
);
create index activity_events_time on public.activity_events (user_id, at desc);

create table public.opened_chests (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  opened_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.skill_maps enable row level security;
alter table public.skill_nodes enable row level security;
alter table public.skill_prerequisites enable row level security;
alter table public.skill_progress enable row level security;
alter table public.skill_evidence enable row level security;
alter table public.activity_events enable row level security;
alter table public.opened_chests enable row level security;

-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy "own rows" on public.skill_maps for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.skill_nodes for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.skill_prerequisites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.skill_progress for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.skill_evidence for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.opened_chests for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- The history is append-only: undo adds an opposite entry, so there is no update or delete policy.
create policy "read own" on public.activity_events for select to authenticated using (user_id = (select auth.uid()));
create policy "add own" on public.activity_events for insert to authenticated with check (user_id = (select auth.uid()));

revoke all on public.skill_maps, public.skill_nodes, public.skill_prerequisites, public.skill_progress, public.skill_evidence, public.activity_events, public.opened_chests from anon, authenticated;
grant select, insert, update, delete on public.skill_maps, public.skill_nodes, public.skill_prerequisites, public.skill_progress, public.skill_evidence, public.opened_chests to authenticated;
grant select, insert on public.activity_events to authenticated;
