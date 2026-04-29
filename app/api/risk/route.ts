import { filterByConsent } from "@/lib/agents/consentAgent";
import { detectRisks } from "@/lib/agents/riskAgent";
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
  const risks = await detectRisks(filtered);

  return NextResponse.json({ risks, filteredSensitive: consent === "hideSensitive" && !emergency });
}
