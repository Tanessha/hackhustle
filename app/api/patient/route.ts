import { buildAgentRuns, buildMemoryGraph, buildTimeline } from "@/lib/agents/contextAgent";
import { filterByConsent } from "@/lib/agents/consentAgent";
import { getPatient, patients } from "@/data/patient";
import { enrichPatientMemory } from "@/lib/memoryDerivation";
import { getPatientFromSupabase, updateMedicalRecord } from "@/lib/supabaseData";
import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabaseClient";
import type { BPReading, ConsentScope, GlucoseReading } from "@/lib/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId") ?? undefined;
  if (!supabase) return NextResponse.json({ error: "Supabase not configured" }, { status: 500 });
  
  const selectedPatient = enrichPatientMemory((await getPatientFromSupabase(patientId, request.headers.get("authorization"))) ?? getPatient(patientId));
  const consent = searchParams.get("consent") === "hideSensitive" ? "hideSensitive" : "full";
  const scopes = searchParams
    .get("scopes")
    ?.split(",")
    .filter(Boolean) as ConsentScope[] | undefined;
  const emergency = searchParams.get("emergency") === "true";
  const filtered = filterByConsent(selectedPatient, consent, emergency, scopes);
  const memoryGraph = buildMemoryGraph(filtered);
  const patientWithMemory = {
    ...filtered,
    memoryGraph,
    agentRuns: buildAgentRuns({ ...filtered, memoryGraph })
  };

  const { data: accessLogs } = await supabase
    .from("access_logs")
    .select("*")
    .eq("patient_id", patientId)
    .order("created_at", { ascending: false });

  return NextResponse.json({
    patient: patientWithMemory,
    patients: patients.map(({ id, name, age }) => ({ id, name, age })),
    timeline: buildTimeline(patientWithMemory),
    filteredSensitive: consent === "hideSensitive" && !emergency,
    accessLogs: accessLogs || []
  });
}

export async function PATCH(request: NextRequest) {
  const authorization = request.headers.get("authorization");
  const body = await request.json();
  const patientId = body.patientId as string | undefined;
  const bpReading = body.bpReading as BPReading | undefined;
  const glucoseReading = body.glucoseReading as GlucoseReading | undefined;
  const conditions = body.conditions as string[] | undefined;
  const medications = body.medications as string[] | undefined;
  const allergies = body.allergies as string[] | undefined;
  const addConditions = body.addConditions as string[] | undefined;
  const addMedications = body.addMedications as string[] | undefined;
  const addAllergies = body.addAllergies as string[] | undefined;
  const removeMedications = body.removeMedications as string[] | undefined;
  const historySummary = body.historySummary as string | undefined;
  const doctorName = body.doctorName as string | undefined;
  const hospitalName = body.hospitalName as string | undefined;

  if (!patientId) {
    return NextResponse.json({ error: "patientId is required" }, { status: 400 });
  }

  const selectedPatient = (await getPatientFromSupabase(patientId, authorization)) ?? getPatient(patientId);
  const currentRecord = selectedPatient.medicalRecord;

  const result = await updateMedicalRecord(
    patientId,
    {
      ...currentRecord,
      conditions: conditions ?? [...new Set([...(currentRecord.conditions ?? []), ...(addConditions ?? [])])],
      allergies: allergies ?? [...new Set([...(currentRecord.allergies ?? []), ...(addAllergies ?? [])])],
      medications: (medications ?? [...new Set([...(currentRecord.medications ?? []), ...(addMedications ?? [])])]).filter(
        (item) => !(removeMedications ?? []).includes(item)
      ),
      bp_readings: bpReading ? [bpReading, ...(currentRecord.bp_readings ?? [])] : currentRecord.bp_readings,
      glucose_readings: glucoseReading
        ? [glucoseReading, ...(currentRecord.glucose_readings ?? [])]
        : currentRecord.glucose_readings
    },
    authorization
  );

  if (!result || result.error) {
    return NextResponse.json({ error: result?.error?.message ?? "Medical record update failed" }, { status: 500 });
  }

  if (historySummary && supabase) {
    await supabase.from("history").insert({
      patient_id: patientId,
      doctor_name: doctorName ?? "Clinical reviewer",
      hospital_name: hospitalName ?? "Care team",
      summary: historySummary
    });
  }

  return NextResponse.json({ medicalRecord: result.data });
}
