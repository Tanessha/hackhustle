export const doctors = [
  {
    id: "DOC-1001",
    name: "Dr. Asha Mehta",
    hospital: "CityCare Medical Center",
    specialization: "Internal medicine"
  },
  {
    id: "DOC-1002",
    name: "Dr. Omar Lewis",
    hospital: "CityCare Pulmonary Center",
    specialization: "Pulmonology"
  },
  {
    id: "DOC-1003",
    name: "Dr. Lena Morris",
    hospital: "Northside Family Clinic",
    specialization: "Family medicine"
  }
];

export function findDoctor(doctorId: string) {
  return doctors.find((doctor) => doctor.id.toLowerCase() === doctorId.toLowerCase()) ?? doctors[0];
}
