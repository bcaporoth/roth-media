-- How a bill was paid when Brandon marks it paid himself (a check, cash, Venmo...),
-- and the check number. The day it came in goes in paid_at, which already exists.
-- Studio → client → Bills and quotes → Mark paid. Run once in the Supabase SQL editor.
-- Safe to run again.
alter table public.agreements add column if not exists paid_method text not null default '';
alter table public.agreements add column if not exists paid_ref text not null default '';
