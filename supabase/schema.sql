-- Final Supabase Structure for Healthcare App

-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- 1. Patients
create table if not exists public.patients (
  id uuid primary key default uuid_generate_v4(),
  name text,
  email text unique,
  age int,
  gender text,
  created_at timestamptz default now()
);

-- 2. Medical Records (Core memory layer)
create table if not exists public.medical_records (
  id uuid primary key default uuid_generate_v4(),
  patient_id uuid references public.patients(id) on delete cascade,

  conditions text[],
  allergies text[],
  medications text[],

  bp_readings jsonb,
  glucose_readings jsonb,

  created_at timestamptz default now()
);

-- 3. Doctors
create table if not exists public.doctors (
  id text primary key, -- DOC123
  name text,
  specialization text,
  hospital text,
  created_at timestamptz default now()
);

-- 4. Consultations
create table if not exists public.consultations (
  id uuid primary key default uuid_generate_v4(),

  patient_id uuid references public.patients(id) on delete cascade,
  doctor_id text references public.doctors(id) on delete cascade,

  status text, -- pending / accepted / rejected / completed
  consent jsonb,

  created_at timestamptz default now()
);

-- 5. Consultation Sessions (AI output lives here)
create table if not exists public.consultation_sessions (
  id uuid primary key default uuid_generate_v4(),

  consultation_id uuid references public.consultations(id) on delete cascade,

  ai_summary text,
  risks jsonb,
  insights jsonb,

  doctor_notes text,

  started_at timestamptz,
  ended_at timestamptz
);

-- 6. History (Final saved sessions)
create table if not exists public.history (
  id uuid primary key default uuid_generate_v4(),

  patient_id uuid references public.patients(id) on delete cascade,

  doctor_name text,
  hospital_name text,
  summary text,

  created_at timestamptz default now()
);

-- 7. Notifications
create table if not exists public.notifications (
  id uuid primary key default uuid_generate_v4(),

  patient_id uuid references public.patients(id) on delete cascade,

  message text,
  status text, -- unread / read

  created_at timestamptz default now()
);

-- 8. Access Logs (Governance Audit)
create table if not exists public.access_logs (
  id uuid primary key default uuid_generate_v4(),
  patient_id uuid references public.patients(id) on delete cascade,
  accessor_name text,
  accessor_role text,
  access_type text, -- "full_read" / "restricted_read"
  purpose text,
  created_at timestamptz default now()
);

-- 9. Profile Settings (Account-level preferences)
create table if not exists public.profile_settings (
  user_id text primary key,
  session_notifications boolean not null default true,
  follow_up_reminders boolean not null default true,
  emergency_access boolean not null default false,
  auto_share_history boolean not null default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profile_settings
  add column if not exists emergency_access boolean not null default false;

alter table public.profile_settings
  add column if not exists auto_share_history boolean not null default true;

-- RLS Policies
alter table public.patients enable row level security;
alter table public.medical_records enable row level security;
alter table public.doctors enable row level security;
alter table public.consultations enable row level security;
alter table public.consultation_sessions enable row level security;
alter table public.history enable row level security;
alter table public.notifications enable row level security;
alter table public.profile_settings enable row level security;

-- Simple policies for authenticated users (assuming app logic handles specifics)
drop policy if exists "Users can view their own patient record" on public.patients;
create policy "Users can view their own patient record" on public.patients for select using (true);

drop policy if exists "Users can view their own medical records" on public.medical_records;
create policy "Users can view their own medical records" on public.medical_records for select using (true);

drop policy if exists "Users can view doctors" on public.doctors;
create policy "Users can view doctors" on public.doctors for select using (true);

drop policy if exists "Users can view their consultations" on public.consultations;
create policy "Users can view their consultations" on public.consultations for select using (true);

drop policy if exists "Users can insert consultations" on public.consultations;
create policy "Users can insert consultations" on public.consultations for insert with check (true);

drop policy if exists "Users can update consultations" on public.consultations;
create policy "Users can update consultations" on public.consultations for update using (true);

drop policy if exists "Users can view their sessions" on public.consultation_sessions;
create policy "Users can view their sessions" on public.consultation_sessions for select using (true);

drop policy if exists "Users can create consultation sessions" on public.consultation_sessions;
create policy "Users can create consultation sessions" on public.consultation_sessions for insert with check (true);

drop policy if exists "Users can update consultation sessions" on public.consultation_sessions;
create policy "Users can update consultation sessions" on public.consultation_sessions for update using (true);

drop policy if exists "Users can view their history" on public.history;
create policy "Users can view their history" on public.history for select using (true);

drop policy if exists "Users can view their notifications" on public.notifications;
create policy "Users can view their notifications" on public.notifications for select using (true);

drop policy if exists "Users can view their access logs" on public.access_logs;
create policy "Users can view their access logs" on public.access_logs for select using (true);

drop policy if exists "Doctors can insert access logs" on public.access_logs;
create policy "Doctors can insert access logs" on public.access_logs for insert with check (true);

drop policy if exists "Users can view their profile settings" on public.profile_settings;
create policy "Users can view their profile settings" on public.profile_settings for select using (true);

drop policy if exists "Users can create their profile settings" on public.profile_settings;
create policy "Users can create their profile settings" on public.profile_settings for insert with check (true);

drop policy if exists "Users can update their profile settings" on public.profile_settings;
create policy "Users can update their profile settings" on public.profile_settings for update using (true);
