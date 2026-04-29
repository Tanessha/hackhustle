import { patients } from "@/data/patient";

export type DemoUser = {
  id: string;
  role: "patient" | "doctor";
  name: string;
  label: string;
  specialization?: string;
  patientId?: string;
};

export const demoUsers: DemoUser[] = [
  {
    id: "patient-maya",
    role: "patient",
    name: "Maya Raman",
    label: "Respiratory and glucose trend",
    patientId: patients[0].id
  },
  {
    id: "patient-noah",
    role: "patient",
    name: "Noah Chen",
    label: "Blood pressure and lipid trend",
    patientId: patients[1].id
  },
  {
    id: "patient-elena",
    role: "patient",
    name: "Elena Garcia",
    label: "Diabetes and pain management",
    patientId: patients[2].id
  },
  {
    id: "doctor-asha",
    role: "doctor",
    name: "Dr. Asha Mehta",
    label: "Primary care reviewer",
    specialization: "Internal medicine"
  },
  {
    id: "doctor-omar",
    role: "doctor",
    name: "Dr. Omar Lewis",
    label: "Pulmonary consult",
    specialization: "Pulmonology"
  },
  {
    id: "doctor-lena",
    role: "doctor",
    name: "Dr. Lena Morris",
    label: "Longitudinal care",
    specialization: "Family medicine"
  }
];
