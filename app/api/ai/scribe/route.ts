import { NextRequest, NextResponse } from "next/server";

const conditionKeywords = [
  "hypertension",
  "asthma",
  "bronchospasm",
  "prediabetes",
  "diabetes",
  "allergic rhinitis",
  "renal impairment"
];

const medicationKeywords = [
  "albuterol",
  "budesonide",
  "metformin",
  "ibuprofen",
  "amlodipine",
  "cetirizine",
  "prednisone"
];

const allergyKeywords = ["penicillin", "pollen", "dust", "sulfa", "latex"];

function titleCase(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function extractKnownTerms(notes: string, knownTerms: string[], existing: string[]) {
  const lower = notes.toLowerCase();
  const existingLower = existing.map((item) => item.toLowerCase());

  return knownTerms
    .filter((term) => lower.includes(term) && !existingLower.some((item) => item.includes(term)))
    .map(titleCase);
}

function extractStoppedMedications(notes: string, medications: string[]) {
  const lower = notes.toLowerCase();
  return medications.filter((medication) => {
    const med = medication.toLowerCase();
    return lower.includes(med) && /(stop|stopped|discontinue|discontinued|hold|held)/i.test(notes);
  });
}

export async function POST(req: NextRequest) {
  const { notes, currentRecord } = await req.json();
  const conditions = currentRecord?.conditions ?? [];
  const allergies = currentRecord?.allergies ?? [];
  const medications = currentRecord?.medications ?? [];

  const newConditions = extractKnownTerms(notes ?? "", conditionKeywords, conditions);
  const newAllergies = extractKnownTerms(notes ?? "", allergyKeywords, allergies);
  const newMedications = extractKnownTerms(notes ?? "", medicationKeywords, medications);
  const removedMedications = extractStoppedMedications(notes ?? "", medications);

  return NextResponse.json({
    newConditions,
    newAllergies,
    newMedications,
    removedMedications,
    explanation:
      "Local scribe agent matched clinical terms against the existing memory layer. No external API call was made."
  });
}
