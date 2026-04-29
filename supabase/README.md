# Supabase Setup

This app uses Supabase Auth for real email/password login and Postgres tables for the clinical data model.

## 1. Create Auth Users

In Supabase Dashboard, go to **Authentication > Users > Add user** and create:

| Email | Password | Role |
| --- | --- | --- |
| patient1@gmail.com | patient123 | Patient |
| patient2@gmail.com | patient123 | Patient |
| patient3@gmail.com | patient123 | Patient |
| doctor1@gmail.com | doctor123 | Doctor |
| doctor2@gmail.com | doctor123 | Doctor |
| doctor3@gmail.com | doctor123 | Doctor |

For a hackathon demo, disable email confirmation in **Authentication > Providers > Email** or mark the users confirmed.

## 2. Create Tables And Policies

Open **SQL Editor** and run:

1. `supabase/schema.sql`
2. `supabase/seed.sql`

The seed maps Auth users to rows in `profiles`, then creates three patients and sample clinical records.

## 3. Configure The App

Create `.env.local` from `.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Restart the dev server after changing env vars.

Clinical agents run locally in the app. No external AI API key is required for the secure demo flow.

## Model

- `auth.users` stores real login identities.
- `profiles` stores role, display name, specialization, and patient mapping.
- `patients` stores patient demographics.
- `visits`, `conditions`, `allergies`, `medications`, and `lab_results` store clinical memory.
- `consultation_requests` stores patient-created doctor review requests.
- `access_logs` stores access and emergency override audit events.

RLS is enabled on all public tables. Patients can read their own records. Doctors can read clinical records for demo consultation review.
