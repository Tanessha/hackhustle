-- Patient Memory Layer: one-file Supabase setup
-- Paste this entire file into Supabase SQL Editor and run it.
-- It creates the app tables, RLS policies, and demo clinical data.
--
-- Optional Auth step:
-- Create these users in Authentication > Users if you want real Supabase Auth:
-- patient1@gmail.com / patient123
-- patient2@gmail.com / patient123
-- patient3@gmail.com / patient123
-- doctor1@gmail.com / doctor123
-- doctor2@gmail.com / doctor123
-- doctor3@gmail.com / doctor123

create table if not exists public.patients (
  id text primary key,
  full_name text not null,
  age integer not null,
  blood_type text not null,
  emergency_contact text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.doctors (
  id text primary key,
  full_name text not null,
  email text unique,
  hospital text not null,
  specialization text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('patient', 'doctor')),
  full_name text not null,
  specialization text,
  patient_id text references public.patients(id) on delete set null,
  doctor_id text references public.doctors(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  visit_date date not null,
  doctor_name text not null,
  hospital_name text not null,
  reason text not null,
  session_summary text not null,
  notes text not null,
  sensitive boolean not null default false
);

create table if not exists public.conditions (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  name text not null,
  status text not null check (status in ('active', 'stable', 'resolved')),
  sensitive boolean not null default false
);

create table if not exists public.allergies (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  name text not null,
  reaction text not null,
  severity text not null check (severity in ('low', 'moderate', 'high')),
  sensitive boolean not null default false
);

create table if not exists public.medications (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  name text not null,
  purpose text not null,
  outcome text not null check (outcome in ('effective', 'ineffective', 'partial', 'stable')),
  dates text not null,
  sensitive boolean not null default false
);

create table if not exists public.lab_results (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  result_date date not null,
  name text not null,
  value numeric not null,
  unit text not null,
  normal_range text not null,
  abnormal boolean not null default false,
  sensitive boolean not null default false
);

create table if not exists public.consultation_requests (
  id uuid primary key default gen_random_uuid(),
  patient_id text not null references public.patients(id) on delete cascade,
  doctor_id text references public.doctors(id) on delete set null,
  consent_mode text not null check (consent_mode in ('full', 'hideSensitive')),
  emergency_override boolean not null default false,
  status text not null default 'open' check (status in ('open', 'pending', 'accepted', 'rejected', 'completed', 'in_review', 'closed')),
  requested_by uuid references auth.users(id) on delete set null,
  opened_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now()
);

create table if not exists public.access_logs (
  id bigint generated always as identity primary key,
  patient_id text not null references public.patients(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null,
  action text not null,
  created_at timestamptz not null default now()
);

alter table public.patients enable row level security;
alter table public.doctors enable row level security;
alter table public.profiles enable row level security;
alter table public.visits enable row level security;
alter table public.conditions enable row level security;
alter table public.allergies enable row level security;
alter table public.medications enable row level security;
alter table public.lab_results enable row level security;
alter table public.consultation_requests enable row level security;
alter table public.access_logs enable row level security;

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.current_patient_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select patient_id from public.profiles where id = auth.uid()
$$;

drop policy if exists "profiles can read own row" on public.profiles;
create policy "profiles can read own row"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

drop policy if exists "authenticated users can read doctors" on public.doctors;
create policy "authenticated users can read doctors"
on public.doctors for select to authenticated
using (true);

drop policy if exists "patients can read own patient row and doctors can read patients" on public.patients;
create policy "patients can read own patient row and doctors can read patients"
on public.patients for select to authenticated
using (id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients can read own visits and doctors can read visits" on public.visits;
create policy "patients can read own visits and doctors can read visits"
on public.visits for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients can read own conditions and doctors can read conditions" on public.conditions;
create policy "patients can read own conditions and doctors can read conditions"
on public.conditions for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients can read own allergies and doctors can read allergies" on public.allergies;
create policy "patients can read own allergies and doctors can read allergies"
on public.allergies for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients can read own medications and doctors can read medications" on public.medications;
create policy "patients can read own medications and doctors can read medications"
on public.medications for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients can read own labs and doctors can read labs" on public.lab_results;
create policy "patients can read own labs and doctors can read labs"
on public.lab_results for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "patients create own consultation requests" on public.consultation_requests;
create policy "patients create own consultation requests"
on public.consultation_requests for insert to authenticated
with check (patient_id = public.current_patient_id() or requested_by = (select auth.uid()));

drop policy if exists "patients and doctors can read consultation requests" on public.consultation_requests;
create policy "patients and doctors can read consultation requests"
on public.consultation_requests for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

drop policy if exists "authenticated users can write access logs" on public.access_logs;
create policy "authenticated users can write access logs"
on public.access_logs for insert to authenticated
with check (actor_id = (select auth.uid()) or actor_id is null);

drop policy if exists "patients can read own logs and doctors can read logs" on public.access_logs;
create policy "patients can read own logs and doctors can read logs"
on public.access_logs for select to authenticated
using (patient_id = public.current_patient_id() or public.current_user_role() = 'doctor');

insert into public.patients (id, full_name, age, blood_type, emergency_contact) values
  ('PML-1042', 'Maya Raman', 52, 'O+', 'Arun Raman'),
  ('PML-2088', 'Noah Chen', 44, 'A+', 'Mei Chen'),
  ('PML-3197', 'Elena Garcia', 61, 'B-', 'Mateo Garcia')
on conflict (id) do update set
  full_name = excluded.full_name,
  age = excluded.age,
  blood_type = excluded.blood_type,
  emergency_contact = excluded.emergency_contact;

insert into public.doctors (id, full_name, email, hospital, specialization) values
  ('DOC-1001', 'Dr. Asha Mehta', 'doctor1@gmail.com', 'CityCare Medical Center', 'Internal medicine'),
  ('DOC-1002', 'Dr. Omar Lewis', 'doctor2@gmail.com', 'CityCare Pulmonary Center', 'Pulmonology'),
  ('DOC-1003', 'Dr. Lena Morris', 'doctor3@gmail.com', 'Northside Family Clinic', 'Family medicine')
on conflict (id) do update set
  full_name = excluded.full_name,
  email = excluded.email,
  hospital = excluded.hospital,
  specialization = excluded.specialization;

insert into public.profiles (id, role, full_name, patient_id)
select id, 'patient', 'Maya Raman', 'PML-1042' from auth.users where email = 'patient1@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, patient_id = excluded.patient_id;

insert into public.profiles (id, role, full_name, patient_id)
select id, 'patient', 'Noah Chen', 'PML-2088' from auth.users where email = 'patient2@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, patient_id = excluded.patient_id;

insert into public.profiles (id, role, full_name, patient_id)
select id, 'patient', 'Elena Garcia', 'PML-3197' from auth.users where email = 'patient3@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, patient_id = excluded.patient_id;

insert into public.profiles (id, role, full_name, specialization, doctor_id)
select id, 'doctor', 'Dr. Asha Mehta', 'Internal medicine', 'DOC-1001' from auth.users where email = 'doctor1@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, specialization = excluded.specialization, doctor_id = excluded.doctor_id;

insert into public.profiles (id, role, full_name, specialization, doctor_id)
select id, 'doctor', 'Dr. Omar Lewis', 'Pulmonology', 'DOC-1002' from auth.users where email = 'doctor2@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, specialization = excluded.specialization, doctor_id = excluded.doctor_id;

insert into public.profiles (id, role, full_name, specialization, doctor_id)
select id, 'doctor', 'Dr. Lena Morris', 'Family medicine', 'DOC-1003' from auth.users where email = 'doctor3@gmail.com'
on conflict (id) do update set role = excluded.role, full_name = excluded.full_name, specialization = excluded.specialization, doctor_id = excluded.doctor_id;

delete from public.visits;
delete from public.conditions;
delete from public.allergies;
delete from public.medications;
delete from public.lab_results;

insert into public.conditions (patient_id, name, status, sensitive) values
  ('PML-1042', 'Asthma-like recurrent bronchospasm', 'active', false),
  ('PML-1042', 'Prediabetes with rising fasting glucose', 'active', false),
  ('PML-1042', 'Seasonal allergic rhinitis', 'stable', false),
  ('PML-1042', 'Generalized anxiety symptoms', 'active', true),
  ('PML-2088', 'Hypertension with intermittent headaches', 'active', false),
  ('PML-2088', 'Borderline LDL elevation', 'active', false),
  ('PML-2088', 'Seasonal allergic rhinitis', 'stable', false),
  ('PML-2088', 'Work-related stress symptoms', 'active', true),
  ('PML-3197', 'Type 2 diabetes with rising glucose', 'active', false),
  ('PML-3197', 'Osteoarthritis knee pain', 'active', false),
  ('PML-3197', 'Hypothyroidism', 'stable', false),
  ('PML-3197', 'Depressive symptoms', 'active', true);

insert into public.allergies (patient_id, name, reaction, severity, sensitive) values
  ('PML-1042', 'Penicillin', 'Rash and swelling', 'high', false),
  ('PML-1042', 'Dust pollen mix', 'Rhinitis flare', 'moderate', false),
  ('PML-2088', 'Sulfa drugs', 'Hives', 'high', false),
  ('PML-2088', 'Latex', 'Skin irritation', 'moderate', false),
  ('PML-3197', 'Codeine', 'Nausea and dizziness', 'moderate', false),
  ('PML-3197', 'Shellfish', 'Swelling', 'high', false);

insert into public.medications (patient_id, name, purpose, outcome, dates, sensitive) values
  ('PML-1042', 'Albuterol', 'Rescue bronchodilator', 'ineffective', 'Jul 2025 - Sep 2025', false),
  ('PML-1042', 'Albuterol', 'Repeat rescue trial', 'ineffective', 'Sep 2025 - Oct 2025', false),
  ('PML-1042', 'Budesonide inhaler', 'Inflammation control', 'effective', 'Oct 2025 - present', false),
  ('PML-1042', 'Metformin', 'Glucose control', 'partial', 'Dec 2025 - present', false),
  ('PML-1042', 'Ibuprofen', 'Knee pain', 'stable', 'As needed', false),
  ('PML-1042', 'Sertraline', 'Anxiety symptoms', 'ineffective', 'Trial declined after counseling', true),
  ('PML-2088', 'Lisinopril', 'Blood pressure control', 'partial', 'Nov 2025 - present', false),
  ('PML-2088', 'Amlodipine', 'Blood pressure control', 'ineffective', 'Aug 2025 - Sep 2025', false),
  ('PML-2088', 'Amlodipine', 'Repeat pressure control trial', 'ineffective', 'Sep 2025 - Oct 2025', false),
  ('PML-2088', 'Ibuprofen', 'Headache pain', 'stable', 'As needed', false),
  ('PML-3197', 'Metformin', 'Glucose control', 'partial', 'Jul 2025 - present', false),
  ('PML-3197', 'Ibuprofen', 'Knee pain', 'ineffective', 'Aug 2025 - Sep 2025', false),
  ('PML-3197', 'Ibuprofen', 'Repeat pain trial', 'ineffective', 'Oct 2025 - Nov 2025', false),
  ('PML-3197', 'Levothyroxine', 'Thyroid replacement', 'stable', '2024 - present', false);

insert into public.lab_results (patient_id, result_date, name, value, unit, normal_range, abnormal, sensitive) values
  ('PML-1042', '2025-08-02', 'Fasting glucose', 108, 'mg/dL', '70-99', true, false),
  ('PML-1042', '2025-11-20', 'Fasting glucose', 121, 'mg/dL', '70-99', true, false),
  ('PML-1042', '2026-03-18', 'Fasting glucose', 136, 'mg/dL', '70-99', true, false),
  ('PML-1042', '2026-03-18', 'eGFR', 62, 'mL/min', '>60', false, false),
  ('PML-2088', '2025-08-02', 'LDL cholesterol', 132, 'mg/dL', '<100', true, false),
  ('PML-2088', '2025-11-20', 'LDL cholesterol', 146, 'mg/dL', '<100', true, false),
  ('PML-2088', '2026-03-18', 'LDL cholesterol', 158, 'mg/dL', '<100', true, false),
  ('PML-2088', '2026-03-18', 'eGFR', 74, 'mL/min', '>60', false, false),
  ('PML-3197', '2025-08-02', 'Fasting glucose', 142, 'mg/dL', '70-99', true, false),
  ('PML-3197', '2025-11-20', 'Fasting glucose', 156, 'mg/dL', '70-99', true, false),
  ('PML-3197', '2026-03-18', 'Fasting glucose', 171, 'mg/dL', '70-99', true, false),
  ('PML-3197', '2026-03-18', 'eGFR', 58, 'mL/min', '>60', true, false);

insert into public.visits (patient_id, visit_date, doctor_name, hospital_name, reason, session_summary, notes, sensitive) values
  ('PML-1042', '2025-07-12', 'Dr. Priya Shah', 'Northside Family Clinic', 'Wheezing and nighttime cough', 'Initial respiratory flare visit with rescue bronchodilator trial.', 'Given albuterol inhaler. Symptoms returned within three weeks.', false),
  ('PML-1042', '2025-09-08', 'Dr. Omar Lewis', 'CityCare Pulmonary Center', 'Follow-up for respiratory flare', 'Repeat respiratory flare; poor albuterol response noted.', 'Bronchodilator response remained poor. Steroid burst improved symptoms.', false),
  ('PML-1042', '2025-11-20', 'Dr. Lena Morris', 'Northside Family Clinic', 'Fatigue and elevated glucose', 'Metabolic follow-up after repeated elevated fasting glucose.', 'Fasting glucose elevated again; dietary counseling started.', false),
  ('PML-1042', '2026-01-14', 'Dr. Nisha Patel', 'MindWell Behavioral Health', 'Anxiety and sleep disruption', 'Sensitive behavioral health consultation; medication trial declined.', 'Behavioral health visit. SSRI discussed; patient chose therapy first.', true),
  ('PML-1042', '2026-03-18', 'Dr. Lena Morris', 'Northside Family Clinic', 'Primary care check', 'Primary care review showed improved breathing but worsening glucose trend.', 'Respiratory symptoms controlled. Glucose trend still rising.', false),
  ('PML-2088', '2025-08-02', 'Dr. Asha Mehta', 'CityCare Medical Center', 'Headache and blood pressure review', 'Blood pressure pattern reviewed after repeated headaches.', 'Amlodipine trial started.', false),
  ('PML-2088', '2025-11-20', 'Dr. Asha Mehta', 'CityCare Medical Center', 'Lipid follow-up', 'LDL trend remained elevated.', 'Lifestyle changes reviewed and medication options discussed.', false),
  ('PML-3197', '2025-08-02', 'Dr. Lena Morris', 'Northside Family Clinic', 'Joint pain and fatigue', 'Inflammatory symptoms reviewed with medication response concerns.', 'Ibuprofen trial started for knee pain.', false),
  ('PML-3197', '2026-03-18', 'Dr. Lena Morris', 'Northside Family Clinic', 'Diabetes follow-up', 'Glucose trend continued rising despite partial metformin response.', 'Medication adherence and diet reviewed.', false);
