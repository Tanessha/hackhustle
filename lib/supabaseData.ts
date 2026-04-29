import { createClient } from "@supabase/supabase-js";
import type { PatientData, MedicalRecord, HistoryRecord, Notification, Consultation, Doctor } from "@/lib/types";
import { enrichPatientMemory } from "@/lib/memoryDerivation";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

function serverClient(token: string) {
  if (!supabaseUrl || !supabaseAnonKey) return null;
  return createClient(supabaseUrl, supabaseAnonKey, {
    global: {
      headers: {
        Authorization: token
      }
    },
    auth: {
      persistSession: false
    }
  });
}

export async function getPatientFromSupabase(patientId: string | undefined, authorization: string | null): Promise<PatientData | null> {
  if (!patientId || !authorization) return null;
  const supabase = serverClient(authorization);
  if (!supabase) return null;

  // Fetch patient core info
  const { data: patient, error: patientError } = await supabase
    .from("patients")
    .select("id, name, email, age, gender, created_at")
    .eq("id", patientId)
    .single();

  if (patientError || !patient) return null;

  // Fetch related records
  const [medicalRecords, history, notifications] = await Promise.all([
    supabase.from("medical_records").select("*").eq("patient_id", patientId).maybeSingle(),
    supabase.from("history").select("*").eq("patient_id", patientId).order("created_at", { ascending: false }),
    supabase.from("notifications").select("*").eq("patient_id", patientId).order("created_at", { ascending: false })
  ]);

  return enrichPatientMemory({
    id: patient.id,
    name: patient.name,
    email: patient.email,
    age: patient.age,
    gender: patient.gender,
    created_at: patient.created_at,
    medicalRecord: medicalRecords.data || {
      id: '',
      patient_id: patientId,
      conditions: [],
      allergies: [],
      medications: [],
      bp_readings: [],
      glucose_readings: [],
      created_at: new Date().toISOString()
    },
    history: (history.data ?? []).map((h) => ({
      id: h.id,
      patient_id: h.patient_id,
      doctor_name: h.doctor_name,
      hospital_name: h.hospital_name,
      summary: h.summary,
      created_at: h.created_at
    })),
    notifications: (notifications.data ?? []).map((n) => ({
      id: n.id,
      patient_id: n.patient_id,
      message: n.message,
      status: n.status as "unread" | "read",
      created_at: n.created_at
    })),
    risks: []
  });
}

export async function createConsultation(consultation: Partial<Consultation>, authorization: string | null) {
  if (!authorization) return null;
  const supabase = serverClient(authorization);
  if (!supabase) return null;

  return await supabase.from("consultations").insert(consultation).select().single();
}

export async function updateMedicalRecord(patientId: string, record: Partial<MedicalRecord>, authorization: string | null) {
  if (!authorization) return null;
  const supabase = serverClient(authorization);
  if (!supabase) return null;

  return await supabase.from("medical_records").upsert({ ...record, patient_id: patientId }).select().single();
}

export async function getDoctors(authorization: string | null): Promise<Doctor[]> {
  if (!authorization) return [];
  const supabase = serverClient(authorization);
  if (!supabase) return [];

  const { data } = await supabase.from("doctors").select("*");
  return data ?? [];
}

export async function markNotificationRead(notificationId: string, authorization: string | null) {
  if (!authorization) return null;
  const supabase = serverClient(authorization);
  if (!supabase) return null;

  return await supabase.from("notifications").update({ status: "read" }).eq("id", notificationId);
}
