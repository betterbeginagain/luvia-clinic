-- Luvia Clinic • Phase 2 Supabase Schema (Auth + RLS + Storage)
-- Run this in the Supabase SQL Editor for your project.

-- ---------------------------------------------------------------------------
-- Helper: auto-update `updated_at`
-- ---------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 1. Therapy Sessions
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  appointment_id text not null,
  client_id text not null,
  session_number integer not null check (session_number >= 1),
  messages jsonb not null default '[]'::jsonb,
  trust_score integer not null check (trust_score >= 0 and trust_score <= 100),
  emotional_state text not null,
  unlocked_tier integer not null check (unlocked_tier in (1, 2, 3)),
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  status text not null check (status in ('in_progress', 'completed')),
  summary jsonb,
  provider_used text not null default 'simulated',
  updated_at timestamptz not null default now(),
  unique (user_id, appointment_id)
);

alter table public.sessions enable row level security;

create policy "Users manage own sessions - select"
  on public.sessions for select
  using (auth.uid() = user_id);

create policy "Users manage own sessions - insert"
  on public.sessions for insert
  with check (auth.uid() = user_id);

create policy "Users manage own sessions - update"
  on public.sessions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own sessions - delete"
  on public.sessions for delete
  using (auth.uid() = user_id);

drop trigger if exists set_sessions_updated_at on public.sessions;
create trigger set_sessions_updated_at
  before update on public.sessions
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Practice Room Setups
-- ---------------------------------------------------------------------------
create table if not exists public.practice_setups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  client_id text not null,
  layout jsonb not null,
  attire_preset text not null,
  evaluation jsonb not null,
  updated_at timestamptz not null default now(),
  unique (user_id, client_id)
);

alter table public.practice_setups enable row level security;

create policy "Users manage own practice setups - select"
  on public.practice_setups for select
  using (auth.uid() = user_id);

create policy "Users manage own practice setups - insert"
  on public.practice_setups for insert
  with check (auth.uid() = user_id);

create policy "Users manage own practice setups - update"
  on public.practice_setups for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own practice setups - delete"
  on public.practice_setups for delete
  using (auth.uid() = user_id);

drop trigger if exists set_practice_setups_updated_at on public.practice_setups;
create trigger set_practice_setups_updated_at
  before update on public.practice_setups
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Handwritten Session Notes (Portfolio metadata; image lives in Storage)
-- ---------------------------------------------------------------------------
create table if not exists public.session_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  appointment_id text not null,
  client_id text not null,
  session_number integer not null check (session_number >= 1),
  format text not null check (format in ('SOAP', 'DAP')),
  file_name text not null,
  storage_path text not null,
  reflection_checklist jsonb not null default '[]'::jsonb,
  student_reflection text not null default '',
  uploaded_at timestamptz not null default now(),
  unique (user_id, appointment_id)
);

alter table public.session_notes enable row level security;

create policy "Users manage own session notes - select"
  on public.session_notes for select
  using (auth.uid() = user_id);

create policy "Users manage own session notes - insert"
  on public.session_notes for insert
  with check (auth.uid() = user_id);

create policy "Users manage own session notes - update"
  on public.session_notes for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own session notes - delete"
  on public.session_notes for delete
  using (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 4. Appointment Overrides (status & note completion lock state)
-- ---------------------------------------------------------------------------
create table if not exists public.appointment_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  appointment_id text not null,
  base_status text check (base_status in ('unlocked', 'scheduled', 'in_progress', 'completed')),
  note_completed boolean,
  updated_at timestamptz not null default now(),
  unique (user_id, appointment_id)
);

alter table public.appointment_overrides enable row level security;

create policy "Users manage own appointment overrides - select"
  on public.appointment_overrides for select
  using (auth.uid() = user_id);

create policy "Users manage own appointment overrides - insert"
  on public.appointment_overrides for insert
  with check (auth.uid() = user_id);

create policy "Users manage own appointment overrides - update"
  on public.appointment_overrides for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own appointment overrides - delete"
  on public.appointment_overrides for delete
  using (auth.uid() = user_id);

drop trigger if exists set_appointment_overrides_updated_at on public.appointment_overrides;
create trigger set_appointment_overrides_updated_at
  before update on public.appointment_overrides
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Private Storage Bucket for Handwritten Session Note Scans
-- Files are stored at `<auth.uid()>/<appointment_id>.jpg`.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('session-notes', 'session-notes', false)
on conflict (id) do nothing;

create policy "Users read own session note images"
  on storage.objects for select
  using (
    bucket_id = 'session-notes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users upload own session note images"
  on storage.objects for insert
  with check (
    bucket_id = 'session-notes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users update own session note images"
  on storage.objects for update
  using (
    bucket_id = 'session-notes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "Users delete own session note images"
  on storage.objects for delete
  using (
    bucket_id = 'session-notes'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
