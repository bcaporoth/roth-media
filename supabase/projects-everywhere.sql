-- Everything is a project (2026-12-17, Brandon: "everything I do is a project",
-- and clients "should be able to see past, present and future" ones).
-- A project is a shoot_days row (the same thing Studio's "+ New project" makes).
-- Its gallery, quote, bills and forms hang off it. Run once in the Supabase
-- SQL editor. Safe to run again: nothing is dropped and the first-project
-- fill-in below only touches clients who have no project at all.

-- What kind of job it is: '' (a shoot, from the Shoots calendar) or 'job'
-- (a website, a listing edit, anything with no scripts and no poses).
alter table public.shoot_days add column if not exists kind text not null default '';
-- Brandon can keep a project off the client's portal.
alter table public.shoot_days add column if not exists show_client boolean not null default true;

-- The project a gallery, an agreement (bill, signed quote, form) belongs to.
-- A quote still waiting keeps its project in submissions.utm->>'day_id'.
alter table public.galleries add column if not exists day_id uuid references public.shoot_days (id) on delete set null;
create index if not exists galleries_day_idx on public.galleries (day_id);
alter table if exists public.agreements add column if not exists day_id uuid references public.shoot_days (id) on delete set null;
create index if not exists agreements_day_idx on public.agreements (day_id);

-- Every client who already has a gallery or a bill but no project gets one
-- first project holding all of it, named after their newest gallery.
do $$
declare
  c record;
  g record;
  new_id uuid;
  has_ag boolean;
begin
  for c in select id, lower(email) as email from public.clients loop
    if exists (select 1 from public.shoot_days d where d.client_id = c.id) then continue; end if;
    select title, event_date into g from public.galleries where client_id = c.id order by created_at desc limit 1;
    select exists (select 1 from public.agreements a where lower(a.client_email) = c.email and a.status <> 'void') into has_ag;
    if g.title is null and not has_ag then continue; end if;
    insert into public.shoot_days (client_id, title, date, kind, status)
      values (c.id, coalesce(nullif(g.title, ''), 'Your project'), g.event_date, 'job', case when g.title is not null then 'delivered' else 'planning' end)
      returning id into new_id;
    update public.galleries set day_id = new_id where client_id = c.id and day_id is null;
    update public.agreements set day_id = new_id where lower(client_email) = c.email and day_id is null;
    update public.submissions set utm = coalesce(utm, '{}'::jsonb) || jsonb_build_object('day_id', new_id::text)
      where kind = 'quote_offer' and lower(email) = c.email and coalesce(utm->>'day_id', '') = '';
  end loop;
end $$;
