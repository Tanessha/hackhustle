export type ConsentMode = "full" | "hideSensitive";
export type ConsentScope = "demographics" | "conditions" | "medications" | "allergies" | "labs" | "vitals" | "history";

export type BPReading = {
  systolic: number;
  diastolic: number;
  timestamp: string;
  source?: "manual" | "doctor";
};

export type GlucoseReading = {
  value: number;
  unit: string;
  timestamp: string;
  source?: "manual" | "doctor";
};

export type MedicalRecord = {
  id: string;
  patient_id: string;
  conditions: string[];
  allergies: string[];
  medications: string[];
  bp_readings: BPReading[];
  glucose_readings: GlucoseReading[];
  created_at: string;
};

export type SourceInstitution = {
  id: string;
  name: string;
  kind: "clinic" | "hospital" | "lab" | "pharmacy" | "virtual";
  recordCount: number;
  lastSync: string;
};

export type TreatmentResponse = {
  medication: string;
  indication: string;
  response: "effective" | "partial" | "ineffective" | "adverse";
  outcome: string;
  source: string;
  date: string;
};

export type MemoryNode = {
  id: string;
  label: string;
  type: "condition" | "medication" | "lab" | "visit" | "risk" | "allergy";
  source: string;
  lastUpdated: string;
  visibility: "shared" | "masked";
  confidence: number;
  why: string;
};

export type AgentRun = {
  id: string;
  name: string;
  status: "complete" | "blocked";
  input: string;
  output: string;
};

export type Patient = {
  id: string;
  name: string;
  email: string;
  age: number;
  gender: string;
  created_at: string;
};

export type Doctor = {
  id: string;
  name: string;
  specialization: string;
  hospital: string;
  created_at: string;
};

export type ConsultationStatus = "pending" | "accepted" | "rejected" | "completed";

export type Consultation = {
  id: string;
  patient_id: string;
  doctor_id: string;
  status: ConsultationStatus;
  consent: {
    mode: ConsentMode;
    scopes?: ConsentScope[];
  };
  created_at: string;
};

export type ConsultationRecord = Consultation;

export type RiskItem = {
  id: string;
  level: "critical" | "warning" | "stable";
  title: string;
  explanation: string;
  why: string;
  score?: number;
};

export type ConsultationSession = {
  id: string;
  consultation_id: string;
  ai_summary: string;
  risks: {
    critical: RiskItem[];
    treatmentFailures: RiskItem[];
    stable: RiskItem[];
  };
  insights: any;
  doctor_notes: string;
  started_at: string;
  ended_at: string;
};

export type HistoryRecord = {
  id: string;
  patient_id: string;
  doctor_name: string;
  hospital_name: string;
  summary: string;
  created_at: string;
};

export type AccessLog = {
  id: string;
  patient_id: string;
  accessor_name: string;
  accessor_role: string;
  access_type: string;
  purpose: string;
  created_at: string;
};

export type Notification = {
  id: string;
  patient_id: string;
  message: string;
  status: "unread" | "read";
  created_at: string;
};

// Legacy/UI Compatibility Types (to be refactored or kept for UI state)
export type PatientData = Patient & {
  medicalRecord: MedicalRecord;
  history: HistoryRecord[];
  notifications: Notification[];
  accessLogs?: AccessLog[];
  risks?: RiskItem[];
  medications?: any[];
  labs?: any[];
  diagnoses?: { name: string; status: string }[];
  sources?: SourceInstitution[];
  treatmentResponses?: TreatmentResponse[];
  memoryGraph?: MemoryNode[];
  agentRuns?: AgentRun[];
  consentReport?: {
    mode: ConsentMode;
    sharedScopes: ConsentScope[];
    blockedScopes: ConsentScope[];
    hiddenItems: number;
    emergencyOverride: boolean;
  };
};

export type TimelineItem = {
  date: string;
  title: string;
  detail: string;
  kind: "Visit" | "Diagnosis" | "Medication" | "Lab" | "Consultation";
  doctorName?: string;
  hospitalName?: string;
  sensitive?: boolean;
};
