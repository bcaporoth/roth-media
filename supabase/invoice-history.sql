-- When each invoice or agreement was emailed, and when the client opened it
-- (2026-12-23). Shown on Studio → Money → Invoices. Safe to run twice.
-- Each entry: { "at": time, "what": "emailed" | "opened", "by": "brandon" | "client" }
alter table public.agreements add column if not exists history jsonb not null default '[]'::jsonb;
