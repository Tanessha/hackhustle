import type { AgentRun, MemoryNode, PatientData, TimelineItem } from "@/lib/types";

export function buildTimeline(patient: PatientData): TimelineItem[] {
  const history: TimelineItem[] = patient.history.map((h) => ({
    date: h.created_at,
    title: `Consultation with ${h.doctor_name}`,
    detail: h.summary,
    kind: "Visit",
    doctorName: h.doctor_name,
    hospitalName: h.hospital_name
  }));

  const diagnoses: TimelineItem[] = (patient.medicalRecord?.conditions ?? []).map((condition) => ({
    date: patient.medicalRecord?.created_at || "",
    title: condition,
    detail: "Condition recorded in medical history.",
    kind: "Diagnosis"
  }));

  const medications: TimelineItem[] = (patient.medicalRecord?.medications ?? []).map((medication) => ({
    date: patient.medicalRecord?.created_at || "",
    title: medication,
    detail: "Medication recorded in medical history.",
    kind: "Medication"
  }));

  return [...history, ...diagnoses, ...medications].sort((a, b) => b.date.localeCompare(a.date));
}

export function prepareClinicalContext(patient: PatientData) {
  const record = patient.medicalRecord;
  return {
    patient: {
      id: patient.id,
      name: patient.name,
      age: patient.age,
      gender: patient.gender
    },
    conditions: record?.conditions ?? [],
    allergies: record?.allergies ?? [],
    medications: record?.medications ?? [],
    vitals: {
      bp: record?.bp_readings ?? [],
      glucose: record?.glucose_readings ?? []
    },
    history: patient.history.map((h) => `${h.created_at} with ${h.doctor_name} at ${h.hospital_name}: ${h.summary}`)
  };
}

export function buildMemoryGraph(patient: PatientData): MemoryNode[] {
  const record = patient.medicalRecord;
  const consentReport = patient.consentReport;
  const sourceFor = (fallback: string) => patient.sources?.[0]?.name ?? fallback;

  const conditions = (record?.conditions ?? []).map((condition) => ({
    id: `condition-${condition.toLowerCase().replaceAll(" ", "-")}`,
    label: condition,
    type: "condition" as const,
    source: sourceFor("Unified clinical record"),
    lastUpdated: record.created_at,
    visibility: "shared" as const,
    confidence: 0.92,
    why: "Longitudinal condition carried across provider encounters."
  }));

  const medications = (record?.medications ?? []).map((medication) => {
    const response = patient.treatmentResponses?.find((item) => item.medication.toLowerCase() === medication.toLowerCase());
    return {
      id: `medication-${medication.toLowerCase().replaceAll(" ", "-")}`,
      label: medication,
      type: "medication" as const,
      source: response?.source ?? "CareBridge Pharmacy",
      lastUpdated: response?.date ?? record.created_at,
      visibility: "shared" as const,
      confidence: response ? 0.95 : 0.86,
      why: response ? `${response.response} response: ${response.outcome}` : "Active medication in reconciled memory."
    };
  });

  const labs = (record?.glucose_readings ?? []).map((reading, index) => ({
    id: `lab-glucose-${index}`,
    label: `Fasting glucose ${reading.value} ${reading.unit}`,
    type: "lab" as const,
    source: "MedLife Diagnostics",
    lastUpdated: reading.timestamp,
    visibility: consentReport?.blockedScopes.includes("labs") ? "masked" as const : "shared" as const,
    confidence: 0.91,
    why: "Used for longitudinal glucose trend analysis."
  }));

  const allergies = (record?.allergies ?? []).map((allergy) => ({
    id: `allergy-${allergy.toLowerCase().replaceAll(" ", "-")}`,
    label: allergy,
    type: "allergy" as const,
    source: sourceFor("Unified clinical record"),
    lastUpdated: record.created_at,
    visibility: consentReport?.blockedScopes.includes("allergies") ? "masked" as const : "shared" as const,
    confidence: 0.88,
    why: "Safety-critical sensitivity retained under patient governance."
  }));

  const visits = patient.history.slice(0, 4).map((visit) => ({
    id: `visit-${visit.id}`,
    label: visit.hospital_name,
    type: "visit" as const,
    source: visit.hospital_name,
    lastUpdated: visit.created_at,
    visibility: "shared" as const,
    confidence: 0.84,
    why: visit.summary
  }));

  return [...conditions, ...medications, ...labs, ...allergies, ...visits].sort((a, b) => b.lastUpdated.localeCompare(a.lastUpdated));
}

export function buildAgentRuns(patient: PatientData): AgentRun[] {
  const sources = patient.sources?.length ?? 1;
  const hidden = patient.consentReport?.hiddenItems ?? 0;
  const graphSize = patient.memoryGraph?.length ?? 0;
  const poorResponses = patient.treatmentResponses?.filter((item) => item.response === "ineffective" || item.response === "adverse").length ?? 0;

  return [
    {
      id: "identity-agent",
      name: "Identity Resolution Agent",
      status: "complete",
      input: `${sources} institution feeds`,
      output: `Linked ${sources} source systems into one patient memory.`
    },
    {
      id: "consent-agent",
      name: "Consent Governance Agent",
      status: hidden > 0 ? "blocked" : "complete",
      input: patient.consentReport?.mode === "hideSensitive" ? "Masked session policy" : "Full session policy",
      output: hidden > 0 ? `Blocked ${hidden} sensitive item(s) before analysis.` : "All requested scopes allowed."
    },
    {
      id: "context-agent",
      name: "Clinical Context Agent",
      status: "complete",
      input: `${graphSize} memory nodes`,
      output: "Ranked longitudinal conditions, medications, labs, and visits for this encounter."
    },
    {
      id: "response-agent",
      name: "Treatment Response Agent",
      status: "complete",
      input: `${patient.treatmentResponses?.length ?? 0} treatment outcomes`,
      output: poorResponses > 0 ? `Found ${poorResponses} prior poor response pattern(s).` : "No repeated poor response pattern found."
    }
  ];
}
