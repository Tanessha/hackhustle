import { filterByConsent } from "@/lib/agents/consentAgent";
import { generateClinicalSummary } from "@/lib/agents/insightAgent";
import { getPatient } from "@/data/patient";
import { getPatientFromSupabase } from "@/lib/supabaseData";
import { enrichPatientMemory } from "@/lib/memoryDerivation";
import { NextRequest, NextResponse } from "next/server";
import type { ConsentScope } from "@/lib/types";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const patientId = searchParams.get("patientId") ?? undefined;
  const consent = searchParams.get("consent") === "hideSensitive" ? "hideSensitive" : "full";
  const scopes = searchParams
    .get("scopes")
    ?.split(",")
    .filter(Boolean) as ConsentScope[] | undefined;
  const emergency = searchParams.get("emergency") === "true";
  
  const selectedPatient = enrichPatientMemory((await getPatientFromSupabase(patientId, request.headers.get("authorization"))) ?? getPatient(patientId));
  const filtered = filterByConsent(selectedPatient, consent, emergency, scopes);
  const summary = await generateClinicalSummary(filtered);

  return NextResponse.json({ summary, filteredSensitive: consent === "hideSensitive" && !emergency });
}
