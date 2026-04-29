import { prepareClinicalContext } from "@/lib/agents/contextAgent";
import type { PatientData } from "@/lib/types";

function localSummary(patient: PatientData) {
  const record = patient.medicalRecord;
  const conditions = record?.conditions ?? [];
  const glucose = (record?.glucose_readings ?? []).map((g) => g.value);
  const medications = record?.medications ?? [];
  
  const glucoseTrend = glucose.length > 1 && glucose[glucose.length - 1] > glucose[0] 
    ? "fasting glucose is rising across recent readings" 
    : "readings are mostly stable";

  return `Patient has ${conditions.join(", ") || "no recorded conditions"}. Pattern: ${glucoseTrend}. Current medications include: ${medications.join(", ") || "none"}.`;
}

export async function generateClinicalSummary(patient: PatientData) {
  const context = prepareClinicalContext(patient);
  const responsePatterns = patient.treatmentResponses
    ?.filter((item) => item.response === "ineffective" || item.response === "adverse" || item.response === "partial")
    .map((item) => `${item.medication}: ${item.response} (${item.outcome})`)
    .slice(0, 2)
    .join("; ");
  const institutions = patient.sources?.map((source) => source.name).join(", ");
  const consentNote = patient.consentReport?.hiddenItems
    ? `${patient.consentReport.hiddenItems} sensitive item(s) were withheld by consent policy before local analysis.`
    : "All shared memory scopes were available for local analysis.";

  return [
    localSummary(patient),
    responsePatterns ? `Treatment memory: ${responsePatterns}.` : "Treatment memory has no repeated poor-response pattern.",
    institutions ? `Reconciled sources: ${institutions}.` : `Context bundle contains ${context.history.length} prior encounter(s).`,
    consentNote
  ].join(" ");
}
