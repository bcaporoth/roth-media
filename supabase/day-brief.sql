-- The day's questions on a project page (2026-11-30).
-- Brandon: "From this page, I should ideally be able to start a questionnaire
-- for the day: what are the objectives, what are we most interested in
-- shooting, things to expect, any other things that might be necessary."
--
-- One small box of answers per shoot day, Brandon only for now (the client's
-- copy of a day never carries it: lib/scripts-server.js dayForClient).
-- Keys: objectives, shoot, expect, other. Safe to run twice.
alter table public.shoot_days add column if not exists brief jsonb not null default '{}'::jsonb;
