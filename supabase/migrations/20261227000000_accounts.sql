-- Skillexp accounts: each person's maps and progress, one row per record, exactly as the app keeps them on the device.
-- Keys: "map:<id>", "progress:<id>", "events:<year-month>", "chests". A row without data marks something that was deleted.
-- Row level security lets nobody read or write the rows of another person.

create table public.saves (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (length(key) between 1 and 80),
  -- Goes up by one with every change. A device that did not see the latest one cannot overwrite it.
  rev integer not null check (rev > 0),
  data jsonb check (data is null or octet_length(data::text) <= 2000000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.saves enable row level security;
-- (select auth.uid()) is evaluated once per statement instead of once per row.
create policy "read own" on public.saves for select to authenticated using (user_id = (select auth.uid()));
create policy "add own" on public.saves for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own" on public.saves for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.saves from anon, authenticated;
grant select, insert, update on public.saves to authenticated;

-- One account must not be able to fill the whole database.
create function public.check_save() returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    if new.key <> old.key or new.rev <> old.rev + 1 then raise exception 'stale revision' using errcode = '40001'; end if;
  elsif (select count(*) from public.saves s where s.user_id = new.user_id) >= 1000 then
    raise exception 'too many records' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger check_save before insert or update on public.saves for each row execute function public.check_save();

-- Everyone can delete their own account. The rows above go with it.
create function public.delete_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = (select auth.uid());
$$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;
