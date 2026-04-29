import type { ConsentMode, ConsentScope, PatientData } from "@/lib/types";

const fullScopes: ConsentScope[] = ["demographics", "conditions", "medications", "allergies", "labs", "vitals", "history"];
const maskedScopes: ConsentScope[] = ["demographics", "conditions", "medications", "vitals", "history"];

export function filterByConsent(
  patient: PatientData,
  mode: ConsentMode,
  emergencyOverride = false,
  scopes?: ConsentScope[]
): PatientData {
  const sharedScopes = emergencyOverride ? fullScopes : scopes ?? (mode === "full" ? fullScopes : maskedScopes);
  const blockedScopes = fullScopes.filter((scope) => !sharedScopes.includes(scope));

  if (mode === "full" || emergencyOverride) {
    return {
      ...patient,
      consentReport: {
        mode,
        sharedScopes,
        blockedScopes: [],
        hiddenItems: 0,
        emergencyOverride
      }
    };
  }

  const hiddenItems =
    (blockedScopes.includes("conditions") ? patient.medicalRecord.conditions.length : 0) +
    (blockedScopes.includes("medications") ? patient.medicalRecord.medications.length : 0) +
    (blockedScopes.includes("allergies") ? patient.medicalRecord.allergies.length : 0) +
    (blockedScopes.includes("vitals") ? patient.medicalRecord.bp_readings.length : 0) +
    (blockedScopes.includes("labs") ? patient.medicalRecord.glucose_readings.length : 0) +
    (blockedScopes.includes("history") ? patient.history.length : 0);

  return {
    ...patient,
    medicalRecord: {
      ...patient.medicalRecord,
      conditions: sharedScopes.includes("conditions") ? patient.medicalRecord.conditions : [],
      medications: sharedScopes.includes("medications") ? patient.medicalRecord.medications : [],
      allergies: sharedScopes.includes("allergies") ? patient.medicalRecord.allergies : [],
      bp_readings: sharedScopes.includes("vitals") ? patient.medicalRecord.bp_readings : [],
      glucose_readings: sharedScopes.includes("labs") ? patient.medicalRecord.glucose_readings : []
    },
    history: sharedScopes.includes("history") ? patient.history : [],
    consentReport: {
      mode,
      sharedScopes,
      blockedScopes,
      hiddenItems,
      emergencyOverride
    }
  };
}
