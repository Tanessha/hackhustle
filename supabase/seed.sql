-- Seed data for the new schema.
-- Safe to rerun: patients are matched by email, and related demo rows are only inserted when missing.

-- 1. Doctors
insert into public.doctors (id, name, specialization, hospital) values
  ('DOC-1001', 'Dr. Priya Shah', 'Internal Medicine', 'Northside Family Clinic'),
  ('DOC-1002', 'Dr. Omar Lewis', 'Pulmonology', 'CityCare Pulmonary Center'),
  ('DOC-1003', 'Dr. Lena Morris', 'Family Medicine', 'Northside Family Clinic')
on conflict (id) do update set
  name = excluded.name,
  specialization = excluded.specialization,
  hospital = excluded.hospital;

-- 2. Patients
insert into public.patients (id, name, email, age, gender) values
  ('a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11', 'Maya Raman', 'maya.raman@example.com', 52, 'Female'),
  ('b1ffcd22-1d1c-4ef9-cc7e-7cc0ce491b22', 'Noah Chen', 'noah.chen@example.com', 44, 'Male')
on conflict (email) do update set
  name = excluded.name,
  age = excluded.age,
  gender = excluded.gender;

-- 3. Medical Records
with patient_refs as (
  select id, email from public.patients where email in ('maya.raman@example.com', 'noah.chen@example.com')
),
medical_seed as (
  select
    p.id as patient_id,
    array['Asthma-like recurrent bronchospasm', 'Prediabetes', 'Allergic rhinitis']::text[] as conditions,
    array['Penicillin', 'Dust pollen']::text[] as allergies,
    array['Albuterol', 'Budesonide', 'Metformin']::text[] as medications,
    '[{"systolic": 120, "diastolic": 80, "timestamp": "2025-07-12T10:00:00Z"}]'::jsonb as bp_readings,
    '[{"value": 108, "unit": "mg/dL", "timestamp": "2025-08-02T08:00:00Z"}]'::jsonb as glucose_readings
  from patient_refs p
  where p.email = 'maya.raman@example.com'

  union all

  select
    p.id as patient_id,
    array['Hypertension', 'Hyperlipidemia']::text[] as conditions,
    array['Sulfa drugs']::text[] as allergies,
    array['Lisinopril', 'Atorvastatin']::text[] as medications,
    '[{"systolic": 142, "diastolic": 92, "timestamp": "2025-08-15T09:00:00Z"}]'::jsonb as bp_readings,
    '[{"value": 98, "unit": "mg/dL", "timestamp": "2025-08-15T09:00:00Z"}]'::jsonb as glucose_readings
  from patient_refs p
  where p.email = 'noah.chen@example.com'
)
insert into public.medical_records (patient_id, conditions, allergies, medications, bp_readings, glucose_readings)
select patient_id, conditions, allergies, medications, bp_readings, glucose_readings
from medical_seed seed
where not exists (
  select 1 from public.medical_records existing where existing.patient_id = seed.patient_id
);

delete from public.history
where summary in (
  'Cardiology consult: EKG normal, slight bradycardia noted. Patient advised to reduce caffeine.',
  'Respiratory panel: Evidence of prior viral pneumonia. Prescribed Advair for 3 months.',
  'Initial respiratory flare visit with rescue bronchodilator trial.',
  'Routine follow-up for blood pressure management.'
);

-- 4. Access Logs (Governance Demo)
with maya as (
  select id from public.patients where email = 'maya.raman@example.com' limit 1
),
access_seed as (
  select id as patient_id, 'Dr. Priya Shah' as accessor_name, 'Primary Care' as accessor_role, 'full_read' as access_type, 'Pre-consultation clinical review' as purpose from maya
  union all
  select id, 'AI Risk Agent', 'System Agent', 'restricted_read', 'Automated vital trend analysis' from maya
  union all
  select id, 'Dr. Sarah Mitchell', 'Cardiologist', 'full_read', 'Mayo Clinic follow-up sync' from maya
)
insert into public.access_logs (patient_id, accessor_name, accessor_role, access_type, purpose)
select patient_id, accessor_name, accessor_role, access_type, purpose
from access_seed seed
where not exists (
  select 1
  from public.access_logs existing  
  where existing.patient_id = seed.patient_id
    and existing.accessor_name = seed.accessor_name
    and existing.access_type = seed.access_type
    and existing.purpose = seed.purpose
);

-- 5. Default Account Settings
alter table public.profile_settings
  add column if not exists emergency_access boolean not null default false;

alter table public.profile_settings
  add column if not exists auto_share_history boolean not null default true;

insert into public.profile_settings (user_id, session_notifications, follow_up_reminders, emergency_access, auto_share_history) values
  ('mock-id', true, true, false, true)
on conflict (user_id) do update set
  session_notifications = excluded.session_notifications,
  follow_up_reminders = excluded.follow_up_reminders,
  emergency_access = excluded.emergency_access,
  auto_share_history = excluded.auto_share_history,
  updated_at = now();
