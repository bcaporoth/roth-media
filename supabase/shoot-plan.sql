-- Plan Your Shoot (2026-12-01): a short questionnaire the client answers at the
-- very start of a project, on their own project page. The answers stay with
-- that project: { answers, sent_at, updated_at } (lib/scripts.js SHOOT_PLAN).
-- Safe to run twice.
alter table public.shoot_days add column if not exists plan jsonb not null default '{}'::jsonb;
