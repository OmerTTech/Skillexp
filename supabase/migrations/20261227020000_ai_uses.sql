-- How often each person used the site's own AI today. The keys behind it are shared by everyone, so nobody may spend them all.
create table public.ai_uses (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  uses integer not null default 1,
  primary key (user_id, day)
);
create index ai_uses_day on public.ai_uses (day);
alter table public.ai_uses enable row level security;
revoke all on public.ai_uses from public, anon, authenticated;

-- Takes one use. False: this person (60) or the whole site (1500) is done for today. Change the two numbers here and run the function again.
create or replace function public.ai_take() returns boolean language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date := (now() at time zone 'Asia/Baku')::date;
begin
  if me is null then raise exception 'sign_in'; end if;
  delete from public.ai_uses where day < today - 30;
  if (select coalesce(sum(uses), 0) from public.ai_uses where day = today) >= 1500 then return false; end if;
  insert into public.ai_uses as u (user_id, day) values (me, today)
    on conflict (user_id, day) do update set uses = u.uses + 1 where u.uses < 60;
  return found;
end $$;
revoke all on function public.ai_take() from public, anon;
grant execute on function public.ai_take() to authenticated;
