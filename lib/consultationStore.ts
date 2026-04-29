"use client";

import type { Consultation, HistoryRecord } from "@/lib/types";

const consultationsKey = "pml-consultations";
const activeKey = "pml-active-consultation-id";
const historyKey = "pml-history-records";

export function readConsultations(): Consultation[] {
  if (typeof window === "undefined") return [];
  return JSON.parse(window.localStorage.getItem(consultationsKey) ?? "[]");
}

export function writeConsultations(records: Consultation[]) {
  window.localStorage.setItem(consultationsKey, JSON.stringify(records));
}

export function upsertConsultation(record: Consultation) {
  const records = readConsultations();
  const next = [record, ...records.filter((item) => item.id !== record.id)];
  writeConsultations(next);
  window.localStorage.setItem(activeKey, record.id);
}

export function updateConsultation(id: string, patch: Partial<Consultation>) {
  const records = readConsultations();
  const next = records.map((record) => (record.id === id ? { ...record, ...patch } : record));
  writeConsultations(next);
  return next.find((record) => record.id === id);
}

export function activeConsultation() {
  const id = typeof window === "undefined" ? null : window.localStorage.getItem(activeKey);
  return readConsultations().find((record) => record.id === id) ?? readConsultations()[0];
}

export function setActiveConsultation(id: string) {
  window.localStorage.setItem(activeKey, id);
}

export function readHistory(): HistoryRecord[] {
  if (typeof window === "undefined") return [];
  return JSON.parse(window.localStorage.getItem(historyKey) ?? "[]");
}

export function addHistory(record: HistoryRecord) {
  const next = [record, ...readHistory().filter((item) => item.id !== record.id)];
  window.localStorage.setItem(historyKey, JSON.stringify(next));
}

