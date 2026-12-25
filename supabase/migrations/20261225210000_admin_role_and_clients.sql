-- Luvia Clinic • Admin Role, Private is_admin() Helper & Dynamic Clients Table
-- Migration: 20261225210000_admin_role_and_clients

create schema if not exists private;

-- Ensure updated_at helper exists regardless of prior schema execution order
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
-- 1. User Roles (student | admin)
-- ---------------------------------------------------------------------------
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'admin')),
  created_at timestamptz not null default now()
);

alter table public.user_roles enable row level security;

-- ---------------------------------------------------------------------------
-- 2. Private Admin Check Helper (not exposed in PostgREST public schema)
-- ---------------------------------------------------------------------------
create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

drop policy if exists "Users read own role or admins read all" on public.user_roles;
create policy "Users read own role or admins read all"
  on public.user_roles for select
  to authenticated
  using (auth.uid() = user_id or private.is_admin());

drop policy if exists "Admins insert roles" on public.user_roles;
create policy "Admins insert roles"
  on public.user_roles for insert
  to authenticated
  with check (private.is_admin());

drop policy if exists "Admins update roles" on public.user_roles;
create policy "Admins update roles"
  on public.user_roles for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists "Admins delete roles" on public.user_roles;
create policy "Admins delete roles"
  on public.user_roles for delete
  to authenticated
  using (private.is_admin());

-- ---------------------------------------------------------------------------
-- 3. Dynamic AI Client Personas Table
-- ---------------------------------------------------------------------------
create table if not exists public.clients (
  id text primary key,
  slug text not null unique,
  name text not null,
  age integer not null check (age >= 1 and age <= 120),
  archetype text not null,
  role_summary text not null default '',
  intake_summary text not null default '',
  avatar_initials text not null,
  accent_tone text not null default 'sage' check (accent_tone in ('sage', 'slate')),
  starting_trust_score integer not null default 15 check (starting_trust_score >= 0 and starting_trust_score <= 100),
  default_emotional_state text not null default 'guarded' check (default_emotional_state in ('guarded', 'neutral', 'tense', 'open', 'distressed')),
  presenting_concerns jsonb not null default '[]'::jsonb,
  disclosure_tiers jsonb not null,
  triggers jsonb not null default '[]'::jsonb,
  preferred_attire jsonb not null default '["smart_casual"]'::jsonb,
  sensitive_attire jsonb not null default '["overly_flashy"]'::jsonb,
  ideal_chair_angle_degrees integer not null default 45,
  prefers_no_desk_barrier boolean not null default true,
  planned_sessions integer not null default 4 check (planned_sessions >= 1 and planned_sessions <= 12),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.clients enable row level security;

drop policy if exists "Authenticated users can read clients" on public.clients;
create policy "Authenticated users can read clients"
  on public.clients for select
  to authenticated
  using (true);

drop policy if exists "Admins can insert clients" on public.clients;
create policy "Admins can insert clients"
  on public.clients for insert
  to authenticated
  with check (private.is_admin());

drop policy if exists "Admins can update clients" on public.clients;
create policy "Admins can update clients"
  on public.clients for update
  to authenticated
  using (private.is_admin())
  with check (private.is_admin());

drop policy if exists "Admins can delete clients" on public.clients;
create policy "Admins can delete clients"
  on public.clients for delete
  to authenticated
  using (private.is_admin());

drop trigger if exists set_clients_updated_at on public.clients;
create trigger set_clients_updated_at
  before update on public.clients
  for each row execute function public.handle_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Admin-Only Aggregate Overview Stats RPC
-- ---------------------------------------------------------------------------
create or replace function public.get_admin_overview_stats()
returns table (
  user_count bigint,
  admin_count bigint,
  client_count bigint,
  session_count bigint,
  completed_sessions bigint,
  note_count bigint,
  practice_setup_count bigint
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not private.is_admin() then
    raise exception 'Forbidden: admin role required';
  end if;

  return query
  select
    (select count(*) from auth.users),
    (select count(*) from public.user_roles where role = 'admin'),
    (select count(*) from public.clients),
    (select count(*) from public.sessions),
    (select count(*) from public.sessions where status = 'completed'),
    (select count(*) from public.session_notes),
    (select count(*) from public.practice_setups);
end;
$$;

revoke all on function public.get_admin_overview_stats() from public;
grant execute on function public.get_admin_overview_stats() to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Seed Nethmi and Liam (matches PROJECT_BRIEF.md)
-- ---------------------------------------------------------------------------
insert into public.clients (
  id,
  slug,
  name,
  age,
  archetype,
  role_summary,
  intake_summary,
  avatar_initials,
  accent_tone,
  starting_trust_score,
  default_emotional_state,
  presenting_concerns,
  disclosure_tiers,
  triggers,
  preferred_attire,
  sensitive_attire,
  ideal_chair_angle_degrees,
  prefers_no_desk_barrier,
  planned_sessions
)
values
(
  'client-nethmi',
  'nethmi',
  'Nethmi',
  21,
  'Avoidant University Student',
  'Third-year undergraduate balancing coursework and fatigue',
  'Referred through campus wellness after missing two tutorial blocks. Arrives politely and keeps eye contact brief, attributing recent exhaustion to upcoming examinations.',
  'Ne',
  'sage',
  15,
  'guarded',
  '["Persistent exam stress","Fragmented sleep before deadlines","Withdrawal from peers"]'::jsonb,
  '[
    {"level":1,"label":"Guarded","minTrust":0,"maxTrust":39,"summary":"Surface complaints about exam stress and sleep.","keyThemes":["Heavy revision schedule","Difficulty falling asleep","Minimizing emotional strain"]},
    {"level":2,"label":"Partial","minTrust":40,"maxTrust":74,"summary":"Admits feeling isolated and fearing academic failure.","keyThemes":["Avoiding study groups","Fear of disappointing others","Imposter feelings in lectures"]},
    {"level":3,"label":"Core Issue","minTrust":75,"maxTrust":100,"summary":"Reveals hidden family grief and guilt affecting her studies.","keyThemes":["Unprocessed family loss","Guilt about leaving home for university","Linking self-worth to academic endurance"]}
  ]'::jsonb,
  '[
    {"id":"nethmi-trig-1","label":"45° open seating","category":"environment","effect":"positive","description":"Angled seating reduces pressure to sustain direct eye contact during hesitant pauses.","estimatedTrustImpact":8},
    {"id":"nethmi-trig-2","label":"Warm, calm tone","category":"communication","effect":"positive","description":"Measured vocal warmth signals safety without pushing for rapid self-disclosure.","estimatedTrustImpact":6},
    {"id":"nethmi-trig-3","label":"Open-ended validation","category":"communication","effect":"positive","description":"Reflecting her effort and allowing her to lead helps lower avoidance.","estimatedTrustImpact":10},
    {"id":"nethmi-trig-4","label":"Direct confrontation","category":"communication","effect":"negative","description":"Pressing for underlying feelings too early increases withdrawal and guarded replies.","estimatedTrustImpact":-12},
    {"id":"nethmi-trig-5","label":"Desk barrier between chairs","category":"environment","effect":"negative","description":"A physical desk separating therapist and client reinforces institutional distance.","estimatedTrustImpact":-9}
  ]'::jsonb,
  '["smart_casual"]'::jsonb,
  '["formal","overly_flashy"]'::jsonb,
  45,
  true,
  4
),
(
  'client-liam',
  'liam',
  'Liam',
  38,
  'Guarded Veteran / Working Parent',
  'Logistics supervisor and father of two navigating chronic tension',
  'Booked at his partner''s encouragement. Opens with dry humor and brief answers, insisting he is simply stretched thin between shifts and family responsibilities.',
  'Li',
  'slate',
  10,
  'guarded',
  '["Deflecting with humor","Short, guarded answers","Attributes strain to ''just being busy''"]'::jsonb,
  '[
    {"level":1,"label":"Guarded","minTrust":0,"maxTrust":39,"summary":"Deflects with humor or short answers; blames \"just being busy.\"","keyThemes":["Minimizing fatigue as routine work stress","Quick subject changes","Testing clinician credibility"]},
    {"level":2,"label":"Partial","minTrust":40,"maxTrust":74,"summary":"Shares hypervigilance, irritability, and poor sleep.","keyThemes":["Scanning exits and crowded rooms","Short temper at home after long shifts","Restless, interrupted nights"]},
    {"level":3,"label":"Core Issue","minTrust":75,"maxTrust":100,"summary":"Opens up about anxiety around failing to protect his family.","keyThemes":["Carrying silent responsibility for everyone''s safety","Fear of letting his children see him struggle","Tension between vulnerability and self-reliance"]}
  ]'::jsonb,
  '[
    {"id":"liam-trig-1","label":"Clear boundaries","category":"boundaries","effect":"positive","description":"Transparent session structure and confidentiality cues build steady respect.","estimatedTrustImpact":8},
    {"id":"liam-trig-2","label":"Respectful pacing","category":"pacing","effect":"positive","description":"Following his tempo without rushing into emotional labels keeps him engaged.","estimatedTrustImpact":9},
    {"id":"liam-trig-3","label":"Unhurried silence","category":"pacing","effect":"positive","description":"Allowing quiet moments lets him weigh what feels safe enough to voice.","estimatedTrustImpact":7},
    {"id":"liam-trig-4","label":"Overly flashy attire","category":"attire","effect":"negative","description":"Ostentatious accessories or styling feel disconnected and erode credibility.","estimatedTrustImpact":-10},
    {"id":"liam-trig-5","label":"Rushed advice","category":"pacing","effect":"negative","description":"Offering quick fixes before listening triggers skepticism and humor-based deflection.","estimatedTrustImpact":-11}
  ]'::jsonb,
  '["smart_casual","formal"]'::jsonb,
  '["overly_flashy","too_casual"]'::jsonb,
  60,
  true,
  4
)
on conflict (id) do nothing;
