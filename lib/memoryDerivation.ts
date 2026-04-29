import type { PatientData, SourceInstitution, TreatmentResponse } from "@/lib/types";

function sourceKind(name: string): SourceInstitution["kind"] {
  if (/lab|diagnostic/i.test(name)) return "lab";
  if (/pharmacy|rx/i.test(name)) return "pharmacy";
  if (/virtual|remote|tele/i.test(name)) return "virtual";
  if (/hospital|center/i.test(name)) return "hospital";
  return "clinic";
}

export function deriveSources(patient: PatientData): SourceInstitution[] {
  const counts = new Map<string, { count: number; lastSync: string }>();

  for (const visit of patient.history ?? []) {
    const current = counts.get(visit.hospital_name);
    counts.set(visit.hospital_name, {
      count: (current?.count ?? 0) + 1,
      lastSync: current && current.lastSync > visit.created_at ? current.lastSync : visit.created_at
    });
  }

  if ((patient.medicalRecord.glucose_readings ?? []).length > 0) {
    const latest = patient.medicalRecord.glucose_readings
      .map((item) => item.timestamp)
      .sort()
      .at(-1) ?? patient.medicalRecord.created_at;
    counts.set("Lab results feed", {
      count: patient.medicalRecord.glucose_readings.length,
      lastSync: latest
    });
  }

  if ((patient.medicalRecord.medications ?? []).length > 0) {
    counts.set("Medication reconciliation feed", {
      count: patient.medicalRecord.medications.length,
      lastSync: patient.medicalRecord.created_at
    });
  }

  return [...counts.entries()]
    .map(([name, value]) => ({
      id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
      name,
      kind: sourceKind(name),
      recordCount: value.count,
      lastSync: value.lastSync
    }))
    .sort((a, b) => b.lastSync.localeCompare(a.lastSync));
}

export function deriveTreatmentResponses(patient: PatientData): TreatmentResponse[] {
  const responses: TreatmentResponse[] = [];

  for (const medication of patient.medicalRecord.medications ?? []) {
    const medicationRegex = new RegExp(medication.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const matchingVisits = (patient.history ?? []).filter((visit) => medicationRegex.test(visit.summary));

    for (const visit of matchingVisits) {
      const summary = visit.summary.toLowerCase();
      const response: TreatmentResponse["response"] = /poor|ineffective|returned|failed|worsening/.test(summary)
        ? "ineffective"
        : /partial|continued|still/.test(summary)
          ? "partial"
          : /improved|controlled|resolved|stable/.test(summary)
            ? "effective"
            : "partial";

      responses.push({
        medication,
        indication: visit.summary.split(".")[0] || "Recorded clinical encounter",
        response,
        outcome: visit.summary,
        source: visit.hospital_name,
        date: visit.created_at
      });
    }
  }

  return responses.sort((a, b) => b.date.localeCompare(a.date));
}

export function enrichPatientMemory(patient: PatientData): PatientData {
  return {
    ...patient,
    sources: deriveSources(patient),
    treatmentResponses: deriveTreatmentResponses(patient)
  };
}
