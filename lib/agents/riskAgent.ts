import type { PatientData, RiskItem } from "@/lib/types";

function rising(values: number[]) {
  return values.length >= 3 && values.every((value, index) => index === 0 || value > values[index - 1]);
}

function explain(title: string, why: string) {
  return `${title}: ${why}.`;
}

export async function detectRisks(patient: PatientData): Promise<any> {
  const critical: RiskItem[] = [];
  const treatmentFailures: RiskItem[] = [];
  const stable: RiskItem[] = [];

  const medCounts = (patient.treatmentResponses || []).reduce<Record<string, number>>((counts, item) => {
    if (item.response === "ineffective" || item.response === "adverse") counts[item.medication] = (counts[item.medication] ?? 0) + 1;
    return counts;
  }, {});

  for (const [name, count] of Object.entries(medCounts)) {
    if (count >= 2) {
      const why = `${name} was documented as ineffective in ${count} separate medication entries`;
      treatmentFailures.push({
        id: `failed-${name}`,
        level: "warning",
        title: `Repeated poor response to ${name}`,
        explanation: explain(`Repeated poor response to ${name}`, why),
        why
      });
    }
  }

  const glucoseReadings = patient.medicalRecord.glucose_readings ?? [];
  if (rising(glucoseReadings.map((lab) => lab.value))) {
    const first = glucoseReadings[0];
    const last = glucoseReadings[glucoseReadings.length - 1];
    const why = `fasting glucose rose from ${first.value} to ${last.value} ${last.unit} across ${glucoseReadings.length} reports`;
    critical.push({
      id: "rising-fasting-glucose",
      level: "critical",
      title: "Rising fasting glucose trend",
      explanation: explain("Rising fasting glucose trend", why),
      why
    });
  }

  const meds = (patient.medicalRecord.medications || []).map((med) => med.toLowerCase());
  if (meds.includes("ibuprofen") && meds.includes("metformin")) {
    const why = "ibuprofen and metformin are both present, and renal function is not visible in the current consent scope";
    critical.push({
      id: "renal-medication-watch",
      level: "critical",
      title: "Medication safety watch",
      explanation: explain("Medication safety watch", why),
      why
    });
  }

  for (const condition of (patient.medicalRecord.conditions || []).filter((item) => /controlled|stable|rhinitis/i.test(item))) {
    const why = `${condition} appears stable in the active memory layer`;
    stable.push({
      id: `stable-${condition}`,
      level: "stable",
      title: condition,
      explanation: explain(condition, why),
      why
    });
  }

  return { critical, treatmentFailures, stable };
}
