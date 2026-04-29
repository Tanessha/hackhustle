import type { PatientData, MedicalRecord, HistoryRecord, Notification } from "@/lib/types";

const mockMedicalRecord: MedicalRecord = {
  id: "MR-1042",
  patient_id: "PML-1042",
  conditions: ["Asthma-like recurrent bronchospasm", "Prediabetes with rising fasting glucose", "Seasonal allergic rhinitis"],
  allergies: ["Penicillin", "Dust pollen mix"],
  medications: ["Albuterol", "Budesonide inhaler", "Metformin", "Ibuprofen"],
  bp_readings: [
    { systolic: 120, diastolic: 80, timestamp: "2025-07-12T10:00:00Z" },
    { systolic: 128, diastolic: 84, timestamp: "2025-09-08T10:00:00Z" }
  ],
  glucose_readings: [
    { value: 108, unit: "mg/dL", timestamp: "2025-08-02T08:00:00Z" },
    { value: 121, unit: "mg/dL", timestamp: "2025-11-20T08:00:00Z" },
    { value: 136, unit: "mg/dL", timestamp: "2026-03-18T08:00:00Z" }
  ],
  created_at: "2025-07-12T00:00:00Z"
};

const mockHistory: HistoryRecord[] = [
  {
    id: "H-1",
    patient_id: "PML-1042",
    doctor_name: "Dr. Priya Shah",
    hospital_name: "Northside Family Clinic",
    summary: "Initial respiratory flare visit with rescue bronchodilator trial. Given albuterol inhaler. Symptoms returned within three weeks.",
    created_at: "2025-07-12T10:00:00Z"
  },
  {
    id: "H-2",
    patient_id: "PML-1042",
    doctor_name: "Dr. Omar Lewis",
    hospital_name: "CityCare Pulmonary Center",
    summary: "Repeat respiratory flare; poor albuterol response noted. Bronchodilator response remained poor. Steroid burst improved symptoms.",
    created_at: "2025-09-08T10:00:00Z"
  },
  {
    id: "H-3",
    patient_id: "PML-1042",
    doctor_name: "Dr. Lena Morris",
    hospital_name: "Northside Family Clinic",
    summary: "Metabolic follow-up after repeated elevated fasting glucose. Fasting glucose elevated again; dietary counseling started.",
    created_at: "2025-11-20T10:00:00Z"
  },
  {
    id: "H-4",
    patient_id: "PML-1042",
    doctor_name: "Dr. Lena Morris",
    hospital_name: "Northside Family Clinic",
    summary: "Primary care review showed improved breathing but worsening glucose trend. Respiratory symptoms controlled. Glucose trend still rising.",
    created_at: "2026-03-18T10:00:00Z"
  }
];

const mockNotifications: Notification[] = [
  {
    id: "N-1",
    patient_id: "PML-1042",
    message: "New lab result available: Fasting glucose",
    status: "unread",
    created_at: "2026-03-18T12:00:00Z"
  }
];

export const patient: PatientData = {
  id: "PML-1042",
  name: "Maya Raman",
  email: "maya.raman@example.com",
  age: 52,
  gender: "Female",
  created_at: "2025-01-01T00:00:00Z",
  medicalRecord: mockMedicalRecord,
  history: mockHistory,
  notifications: mockNotifications
};

export const patients: PatientData[] = [
  patient,
  {
    ...patient,
    id: "PML-2088",
    name: "Noah Chen",
    email: "noah.chen@example.com",
    age: 44,
    gender: "Male",
    history: mockHistory.map(h => ({ ...h, patient_id: "PML-2088" })),
    notifications: []
  },
  {
    ...patient,
    id: "PML-3197",
    name: "Elena Garcia",
    email: "elena.garcia@example.com",
    age: 61,
    gender: "Female",
    history: mockHistory.map(h => ({ ...h, patient_id: "PML-3197" })),
    notifications: []
  }
];

export function getPatient(patientId?: string) {
  return patients.find((item) => item.id === patientId) ?? patient;
}
