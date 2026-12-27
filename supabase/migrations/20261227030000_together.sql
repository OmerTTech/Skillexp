-- One map learned together with friends: who finished what, and the best practice answers.
-- Nobody sees anything of a map before they share the same map themselves, and only accepted friends see each other.
-- As in the friends file, nobody reads these tables directly. Every way in is one of the functions below.

create table public.together (
  user_id uuid not null references public.profiles (user_id) on delete cascade,
  -- The same in every copy of one map, because a map that is sent keeps the ids of its skills.
  root text not null check (char_length(root) between 1 and 80),
  finished jsonb not null default '[]' check (jsonb_typeof(finished) = 'array' and octet_length(finished::text) <= 1000000),
  -- The map without goals, dates or notes, so that a friend can take over new skills.
  map jsonb check (map is null or octet_length(map::text) <= 2000000),
  map_at bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, root)
);
create index together_root on public.together (root);

-- The best answer of one person to one practice task.
create table public.bests (
  user_id uuid not null,
  root text not null,
  node text not null check (char_length(node) between 1 and 80),
  task text not null check (char_length(task) between 1 and 80),
  score integer not null check (score between 0 and 100),
  answer text not null check (char_length(answer) <= 12000),
  at bigint not null,
  primary key (user_id, root, node, task),
  foreign key (user_id, root) references public.together (user_id, root) on delete cascade
);

-- Which of two answers with the same score is better, and why. It holds for exactly these two answers:
-- a new best answer has another time, so an old verdict is not found any more.
create table public.verdicts (
  first uuid not null references public.profiles (user_id) on delete cascade,
  second uuid not null references public.profiles (user_id) on delete cascade,
  root text not null,
  node text not null,
  task text not null,
  first_at bigint not null,
  second_at bigint not null,
  first_wins boolean not null,
  reason text not null check (char_length(reason) between 1 and 900),
  primary key (first, second, root, node, task),
  check (first < second)
);
create index verdicts_second on public.verdicts (second);

alter table public.together enable row level security;
alter table public.bests enable row level security;
alter table public.verdicts enable row level security;
revoke all on public.together, public.bests, public.verdicts from public, anon, authenticated;

-- Both share this map and are friends.
create function public.shares_with(a uuid, b uuid, p_root text) returns boolean language sql stable security definer set search_path = '' as $$
  select public.friends_with(a, b)
    and exists (select 1 from public.together t where t.user_id = a and t.root = p_root)
    and exists (select 1 from public.together t where t.user_id = b and t.root = p_root);
$$;

-- What the cloud already has of the person who asks, so that a device sends only what is new. Answers are not in it.
create function public.my_together() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('root', t.root, 'finished', t.finished, 'map_at', t.map_at,
      'bests', coalesce((select jsonb_agg(jsonb_build_object('node', b.node, 'task', b.task, 'score', b.score, 'at', b.at)) from public.bests b where b.user_id = who and b.root = t.root), '[]')))
    from public.together t where t.user_id = who), '[]');
end $$;

-- Starts sharing a map, and keeps it up to date afterwards. Without p_start it never starts: another device may have stopped it.
create function public.share_together(p_root text, p_start boolean, p_finished jsonb, p_map jsonb, p_map_at bigint, p_bests jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  perform 1 from public.profiles p where p.user_id = who for update;
  if not exists (select 1 from public.together t where t.user_id = who and t.root = p_root) then
    if not p_start then raise exception 'not_shared'; end if;
    if (select count(*) from public.together t where t.user_id = who) >= 100 then raise exception 'too_many'; end if;
    insert into public.together (user_id, root) values (who, p_root);
  end if;
  update public.together t set finished = coalesce(p_finished, t.finished), map = coalesce(p_map, t.map),
    map_at = case when p_map is null then t.map_at else p_map_at end, updated_at = now() where t.user_id = who and t.root = p_root;
  -- A device that was away for long may still hold an older, lower result. It never replaces a better one.
  insert into public.bests as b (user_id, root, node, task, score, answer, at)
    select who, p_root, x.node, x.task, x.score, x.answer, x.at from jsonb_to_recordset(coalesce(p_bests, '[]')) as x (node text, task text, score integer, answer text, at bigint)
    on conflict (user_id, root, node, task) do update set score = excluded.score, answer = excluded.answer, at = excluded.at
      where excluded.score > b.score or (excluded.score = b.score and excluded.at < b.at);
  if (select count(*) from public.bests b where b.user_id = who and b.root = p_root) > 20000 then raise exception 'too_many'; end if;
end $$;

-- Stops sharing. Everything a friend could see of this map is deleted at once.
create function public.leave_together(p_root text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  delete from public.verdicts v where v.root = p_root and who in (v.first, v.second);
  delete from public.together t where t.user_id = who and t.root = p_root;
end $$;

-- The friends who learn the same map, and what they finished. Empty for somebody who does not share it.
create function public.together_with(p_root text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'name', left(p.card ->> 'name', 60), 'finished', t.finished, 'map_at', t.map_at, 'seen', t.updated_at) order by t.user_id)
    from public.together t join public.profiles p on p.user_id = t.user_id
    where t.root = p_root and t.user_id <> who and public.shares_with(who, t.user_id, p_root)), '[]');
end $$;

create function public.together_map(p_root text, p_handle text) returns jsonb language sql stable security definer set search_path = '' as $$
  select t.map from public.together t join public.profiles p on p.user_id = t.user_id
  where t.root = p_root and p.handle = lower(trim(p_handle)) and public.shares_with(public.me(), t.user_id, p_root);
$$;

-- The best answers of friends to the tasks of one skill, with the verdict against the own answer where there is one.
create function public.skill_bests(p_root text, p_node text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('handle', p.handle, 'name', left(p.card ->> 'name', 60), 'task', b.task, 'score', b.score, 'answer', b.answer, 'at', b.at,
      'verdict', (select jsonb_build_object('wins', case when v.first = who then v.first_wins else not v.first_wins end, 'reason', v.reason, 'mine_at', m.at)
        from public.verdicts v join public.bests m on m.user_id = who and m.root = b.root and m.node = b.node and m.task = b.task
        where v.first = least(who, b.user_id) and v.second = greatest(who, b.user_id) and v.root = b.root and v.node = b.node and v.task = b.task
          and v.first_at = case when who < b.user_id then m.at else b.at end and v.second_at = case when who < b.user_id then b.at else m.at end)))
    from public.bests b join public.profiles p on p.user_id = b.user_id
    where b.root = p_root and b.node = p_node and b.user_id <> who and public.shares_with(who, b.user_id, p_root)), '[]');
end $$;

-- Keeps the first verdict on two answers, so that both friends see the same order.
create function public.save_verdict(p_root text, p_node text, p_task text, p_handle text, p_mine_at bigint, p_their_at bigint, p_wins boolean, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me(); them uuid; mine public.bests; theirs public.bests;
begin
  select p.user_id into them from public.profiles p where p.handle = lower(trim(p_handle));
  if them is null or not public.shares_with(who, them, p_root) then raise exception 'not_friends'; end if;
  select * into mine from public.bests b where b.user_id = who and b.root = p_root and b.node = p_node and b.task = p_task;
  select * into theirs from public.bests b where b.user_id = them and b.root = p_root and b.node = p_node and b.task = p_task;
  -- Only for two answers that are still the best ones and really have the same score.
  if mine.at is distinct from p_mine_at or theirs.at is distinct from p_their_at or mine.score is distinct from theirs.score or mine.at is null then raise exception 'outdated'; end if;
  insert into public.verdicts as v (first, second, root, node, task, first_at, second_at, first_wins, reason)
    values (least(who, them), greatest(who, them), p_root, p_node, p_task, case when who < them then p_mine_at else p_their_at end, case when who < them then p_their_at else p_mine_at end,
      case when who < them then p_wins else not p_wins end, p_reason)
    on conflict (first, second, root, node, task) do update set first_at = excluded.first_at, second_at = excluded.second_at, first_wins = excluded.first_wins, reason = excluded.reason
      where v.first_at <> excluded.first_at or v.second_at <> excluded.second_at;
end $$;

revoke all on function public.shares_with(uuid, uuid, text), public.my_together(), public.share_together(text, boolean, jsonb, jsonb, bigint, jsonb), public.leave_together(text), public.together_with(text),
  public.together_map(text, text), public.skill_bests(text, text), public.save_verdict(text, text, text, text, bigint, bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.my_together(), public.share_together(text, boolean, jsonb, jsonb, bigint, jsonb), public.leave_together(text), public.together_with(text),
  public.together_map(text, text), public.skill_bests(text, text), public.save_verdict(text, text, text, text, bigint, bigint, boolean, text) to authenticated;
