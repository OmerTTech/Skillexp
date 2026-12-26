-- Friends, profiles and maps sent from one person to another.
-- Nobody reads these tables directly. Every way in is one of the functions below, and each one checks who is asking.

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9_]{3,20}$'),
  -- Name, links, streak and progress, as the owner's device made it. No notes and no evidence.
  card jsonb not null check (octet_length(card::text) <= 300000),
  -- True: everyone with the link sees it. False: only friends.
  open boolean not null default false,
  updated_at timestamptz not null default now()
);
create table public.friendships (
  asker uuid not null references public.profiles (user_id) on delete cascade,
  other uuid not null references public.profiles (user_id) on delete cascade,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (asker, other),
  check (asker <> other)
);
create unique index one_link_per_pair on public.friendships (least(asker, other), greatest(asker, other));
create index friendships_other on public.friendships (other);
create table public.gifts (
  id uuid primary key default gen_random_uuid(),
  sender uuid not null references public.profiles (user_id) on delete cascade,
  receiver uuid not null references public.profiles (user_id) on delete cascade,
  title jsonb not null check (octet_length(title::text) <= 4000),
  skills integer not null check (skills between 0 and 5000),
  -- Emptied as soon as the map was taken.
  map jsonb check (map is null or octet_length(map::text) <= 2000000),
  taken boolean not null default false,
  created_at timestamptz not null default now()
);
create index gifts_receiver on public.gifts (receiver);
create index gifts_sender on public.gifts (sender);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.gifts enable row level security;
revoke all on public.profiles, public.friendships, public.gifts from public, anon, authenticated;

-- Who is asking. Stops everything else when nobody is signed in or no name was chosen yet.
create function public.me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null then raise exception 'signed_out'; end if;
  if not exists (select 1 from public.profiles p where p.user_id = who) then raise exception 'no_profile'; end if;
  return who;
end $$;
create function public.friends_with(a uuid, b uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.accepted and ((f.asker = a and f.other = b) or (f.asker = b and f.other = a)));
$$;

create function public.save_profile(p_handle text, p_card jsonb, p_open boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'signed_out'; end if;
  insert into public.profiles (user_id, handle, card, open) values (auth.uid(), lower(trim(p_handle)), p_card, p_open)
    on conflict (user_id) do update set handle = excluded.handle, card = excluded.card, open = excluded.open, updated_at = now();
end $$;

-- Everything the friends page needs, in one answer. A card is only in it for accepted friends.
create function public.friends_page() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null then raise exception 'signed_out'; end if;
  return jsonb_build_object(
    'me', (select jsonb_build_object('handle', p.handle, 'open', p.open) from public.profiles p where p.user_id = who),
    'people', coalesce((select jsonb_agg(jsonb_build_object(
        'handle', p.handle, 'name', case when f.accepted or f.other = who then left(p.card ->> 'name', 60) end,
        'state', case when f.accepted then 'friend' when f.asker = who then 'asked' else 'asks' end,
        'card', case when f.accepted then p.card end, 'seen', case when f.accepted then p.updated_at end) order by f.created_at)
      from public.friendships f join public.profiles p on p.user_id = case when f.asker = who then f.other else f.asker end
      where who in (f.asker, f.other)), '[]'),
    'gifts', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'mine', g.sender = who, 'handle', p.handle, 'name', left(p.card ->> 'name', 60), 'title', g.title, 'skills', g.skills, 'taken', g.taken, 'at', g.created_at) order by g.created_at desc)
      from public.gifts g join public.profiles p on p.user_id = case when g.sender = who then g.receiver else g.sender end
      where (g.receiver = who and not g.taken) or (g.sender = who and g.created_at > now() - interval '30 days')), '[]'));
end $$;

create function public.ask_friend(p_handle text) returns text language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me(); them uuid; link public.friendships;
begin
  -- One request at a time per person, so that the limits below cannot be passed by sending many at once.
  perform 1 from public.profiles p where p.user_id = who for update;
  select p.user_id into them from public.profiles p where p.handle = lower(trim(p_handle));
  if them is null then raise exception 'nobody'; end if;
  if them = who then raise exception 'yourself'; end if;
  select * into link from public.friendships f where (f.asker = who and f.other = them) or (f.asker = them and f.other = who);
  if link.asker = them and not link.accepted then
    update public.friendships f set accepted = true where f.asker = them and f.other = who;
    return 'friend';
  elsif link.asker is not null then
    return case when link.accepted then 'friend' else 'asked' end;
  end if;
  if (select count(*) from public.friendships f where who in (f.asker, f.other)) >= 200
    or (select count(*) from public.friendships f where f.asker = who and not f.accepted) >= 30 then raise exception 'too_many'; end if;
  insert into public.friendships (asker, other) values (who, them) on conflict do nothing;
  return 'asked';
end $$;

-- Yes accepts a request. No refuses it, takes an own request back, or ends the friendship.
create function public.answer_friend(p_handle text, p_yes boolean) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me(); them uuid;
begin
  select p.user_id into them from public.profiles p where p.handle = lower(trim(p_handle));
  if p_yes then
    update public.friendships f set accepted = true where f.asker = them and f.other = who;
  else
    delete from public.friendships f where (f.asker = them and f.other = who) or (f.asker = who and f.other = them);
    delete from public.gifts g where not g.taken and ((g.sender = them and g.receiver = who) or (g.sender = who and g.receiver = them));
  end if;
end $$;

create function public.send_map(p_handle text, p_title jsonb, p_skills integer, p_map jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me(); them uuid;
begin
  perform 1 from public.profiles p where p.user_id = who for update;
  select p.user_id into them from public.profiles p where p.handle = lower(trim(p_handle));
  if them is null or not public.friends_with(who, them) then raise exception 'not_friends'; end if;
  if (select count(*) from public.gifts g where g.sender = who and g.receiver = them and not g.taken) >= 10
    or (select count(*) from public.gifts g where g.sender = who and g.created_at > now() - interval '1 day') >= 50 then raise exception 'too_many'; end if;
  insert into public.gifts (sender, receiver, title, skills, map) values (who, them, p_title, p_skills, p_map);
end $$;
create function public.open_gift(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select g.map from public.gifts g where g.id = p_id and g.receiver = public.me() and not g.taken;
$$;
-- After taking it the map itself is no longer kept here; refusing removes the whole entry.
create function public.close_gift(p_id uuid, p_taken boolean) returns void language plpgsql security definer set search_path = '' as $$
declare who uuid := public.me();
begin
  if p_taken then update public.gifts g set taken = true, map = null where g.id = p_id and g.receiver = who;
  else delete from public.gifts g where g.id = p_id and (g.receiver = who or (g.sender = who and not g.taken)); end if;
end $$;

-- One profile by its name: for everyone if it is open, otherwise for its owner and their friends.
create function public.see_profile(p_handle text) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('handle', p.handle, 'card', p.card, 'seen', p.updated_at) from public.profiles p
  where p.handle = lower(trim(p_handle)) and (p.open or p.user_id = auth.uid() or public.friends_with(p.user_id, auth.uid()));
$$;

revoke all on function public.me(), public.friends_with(uuid, uuid), public.save_profile(text, jsonb, boolean), public.friends_page(), public.ask_friend(text), public.answer_friend(text, boolean),
  public.send_map(text, jsonb, integer, jsonb), public.open_gift(uuid), public.close_gift(uuid, boolean), public.see_profile(text) from public, anon, authenticated;
grant execute on function public.save_profile(text, jsonb, boolean), public.friends_page(), public.ask_friend(text), public.answer_friend(text, boolean),
  public.send_map(text, jsonb, integer, jsonb), public.open_gift(uuid), public.close_gift(uuid, boolean), public.see_profile(text) to authenticated;
grant execute on function public.see_profile(text) to anon;
