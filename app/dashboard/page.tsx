"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Brain,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Filter,
  History as HistoryIcon,
  PencilLine,
  Save,
  Search,
  ShieldCheck,
  User,
  Database,
  LockKeyhole
} from "lucide-react";
import { Badge, Card, formatDate } from "@/components/ui";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { patient as mockPatient } from "@/data/patient";
import { enrichPatientMemory } from "@/lib/memoryDerivation";
import type { AccessLog, BPReading, GlucoseReading, HistoryRecord, PatientData } from "@/lib/types";

type PatientResponse = {
  patient: PatientData;
  filteredSensitive: boolean;
  accessLogs: AccessLog[];
};

type HistorySortKey = "created_at" | "doctor_name" | "hospital_name";
type SortDirection = "asc" | "desc";
type EditableMetric = "glucose" | "bp" | null;
type EditableList = "conditions" | "medications" | "allergies" | null;

const historyHeaders: { key: HistorySortKey; label: string }[] = [
  { key: "created_at", label: "Date" },
  { key: "doctor_name", label: "Provider" },
  { key: "hospital_name", label: "Facility" }
];

const sixMonthsMs = 1000 * 60 * 60 * 24 * 183;

function formatVitalTime(value?: string) {
  if (!value) return "Not recorded";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

function formatVisitDate(value?: string) {
  if (!value) return "No visits yet";
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

function shortReviewSummary(summary: string) {
  const cleaned = summary
    .replace(/^Consultation completed for\s+[^.]+\.?\s*/i, "")
    .replace(/^Notes:\s*/i, "")
    .trim();
  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0]?.trim();
  const fallback = firstSentence || cleaned || "Doctor review completed.";
  return fallback.length > 110 ? `${fallback.slice(0, 107).trim()}...` : fallback;
}

function sortHistory(records: HistoryRecord[], key: HistorySortKey, direction: SortDirection) {
  return [...records].sort((a, b) => {
    const left = key === "created_at" ? new Date(a.created_at).getTime() : a[key].toLowerCase();
    const right = key === "created_at" ? new Date(b.created_at).getTime() : b[key].toLowerCase();
    const result = left > right ? 1 : left < right ? -1 : 0;
    return direction === "asc" ? result : -result;
  });
}

export default function PatientDashboard() {
  const [data, setData] = useState<PatientResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<HistorySortKey>("created_at");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");
  const [historyRange, setHistoryRange] = useState<"recent" | "all">("recent");
  const [editingMetric, setEditingMetric] = useState<EditableMetric>(null);
  const [vitalForm, setVitalForm] = useState({
    glucose: "",
    systolic: "",
    diastolic: ""
  });
  const [editingList, setEditingList] = useState<EditableList>(null);
  const [listDraft, setListDraft] = useState("");
  const [savingVitals, setSavingVitals] = useState(false);
  const [savingList, setSavingList] = useState(false);

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    const user = session ? JSON.parse(session) : null;
    const patientId = user?.patientId;

    async function loadData() {
      if (!patientId || !isSupabaseConfigured || !supabase) {
        setData({ patient: enrichPatientMemory(mockPatient), filteredSensitive: false, accessLogs: mockPatient.accessLogs ?? [] });
        setLoading(false);
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
      const headers: Record<string, string> = token ? { Authorization: token } : {};

      const response = await fetch(`/api/patient?patientId=${patientId}&consent=full`, { headers });
      const nextData = await response.json();
      setData(nextData);
      setLoading(false);
    }

    loadData();

    if (!patientId || !isSupabaseConfigured || !supabase) return;
    const realtimeClient = supabase;

    const channel = realtimeClient
      .channel(`patient-dashboard-${patientId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "medical_records", filter: `patient_id=eq.${patientId}` }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "history", filter: `patient_id=eq.${patientId}` }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `patient_id=eq.${patientId}` }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "access_logs", filter: `patient_id=eq.${patientId}` }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "consultations", filter: `patient_id=eq.${patientId}` }, loadData)
      .subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, []);

  const filteredHistory = useMemo(() => {
    if (!data) return [];
    const sixMonthsAgo = Date.now() - sixMonthsMs;
    const normalizedQuery = query.trim().toLowerCase();
    const rangeFiltered =
      historyRange === "all"
        ? data.patient.history
        : data.patient.history.filter((item) => new Date(item.created_at).getTime() >= sixMonthsAgo);
    const filtered = normalizedQuery
      ? rangeFiltered.filter((item) =>
          [item.summary, item.doctor_name, item.hospital_name].some((value) =>
            value.toLowerCase().includes(normalizedQuery)
          )
        )
      : rangeFiltered;

    return sortHistory(filtered, sortKey, sortDirection);
  }, [data, historyRange, query, sortDirection, sortKey]);

  function toggleSort(key: HistorySortKey) {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(key);
    setSortDirection(key === "created_at" ? "desc" : "asc");
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-6">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm font-bold uppercase tracking-[0.2em] text-slate-400">Synchronizing Health Data...</p>
      </div>
    );
  }

  if (!data) return <div className="py-20 text-center font-bold text-slate-500">Failed to load health archive.</div>;

  const { patient, accessLogs } = data;
  const latestGlucose = patient.medicalRecord.glucose_readings[0];
  const latestBp = patient.medicalRecord.bp_readings[0];
  const lastVisit = patient.history[0];
  const scheduledFollowUp = "None";

  function startMetricEdit(metric: EditableMetric) {
    setEditingMetric(metric);
    setVitalForm({
      glucose: metric === "glucose" && latestGlucose ? String(latestGlucose.value) : "",
      systolic: metric === "bp" && latestBp ? String(latestBp.systolic) : "",
      diastolic: metric === "bp" && latestBp ? String(latestBp.diastolic) : ""
    });
  }

  function startListEdit(list: EditableList) {
    if (!list) return;
    setEditingList(list);
    const source =
      list === "conditions"
        ? patient.medicalRecord.conditions
        : list === "medications"
          ? patient.medicalRecord.medications
          : patient.medicalRecord.allergies;
    setListDraft(source.join(", "));
  }

  async function saveMedicalList() {
    if (!data || !editingList) return;
    setSavingList(true);

    const values = listDraft
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        patient: {
          ...current.patient,
          medicalRecord: {
            ...current.patient.medicalRecord,
            ...(editingList === "conditions"
              ? { conditions: values }
              : editingList === "medications"
                ? { medications: values }
                : { allergies: values })
          }
        }
      };
    });

    if (isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
      const headers: Record<string, string> = token ? { Authorization: token } : {};
      await fetch("/api/patient", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          patientId: patient.id,
          ...(editingList === "conditions"
            ? { conditions: values }
            : editingList === "medications"
              ? { medications: values }
              : { allergies: values })
        })
      });
    }

    setEditingList(null);
    setListDraft("");
    setSavingList(false);
  }

  async function saveVitals() {
    if (!data) return;
    setSavingVitals(true);

    const timestamp = new Date().toISOString();
    const nextBp: BPReading | undefined =
      editingMetric === "bp" && vitalForm.systolic && vitalForm.diastolic
        ? {
            systolic: Number(vitalForm.systolic),
            diastolic: Number(vitalForm.diastolic),
            timestamp,
            source: "manual"
          }
        : undefined;
    const nextGlucose: GlucoseReading | undefined = editingMetric === "glucose" && vitalForm.glucose
      ? {
          value: Number(vitalForm.glucose),
          unit: "mg/dL",
          timestamp,
          source: "manual"
        }
      : undefined;
    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        patient: {
          ...current.patient,
          medicalRecord: {
            ...current.patient.medicalRecord,
            bp_readings: nextBp
              ? [nextBp, ...(current.patient.medicalRecord.bp_readings ?? [])]
              : current.patient.medicalRecord.bp_readings,
            glucose_readings: nextGlucose
              ? [nextGlucose, ...(current.patient.medicalRecord.glucose_readings ?? [])]
              : current.patient.medicalRecord.glucose_readings
          }
        }
      };
    });

    if ((nextBp || nextGlucose) && isSupabaseConfigured && supabase) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
      const headers: Record<string, string> = token ? { Authorization: token } : {};
      await fetch("/api/patient", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ patientId: patient.id, bpReading: nextBp, glucoseReading: nextGlucose })
      });
    }

    setVitalForm({ glucose: "", systolic: "", diastolic: "" });
    setEditingMetric(null);
    setSavingVitals(false);
  }

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white">
        <div className="grid gap-0 lg:grid-cols-[1.5fr_1fr]">
          <div className="relative bg-slate-950 p-8 text-white md:p-10">
            <div className="absolute right-8 top-8 text-white/10">
              <Brain size={150} />
            </div>
            <div className="relative z-10 max-w-2xl">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10">
                  <ShieldCheck size={20} />
                </div>
                <span className="text-xs font-bold uppercase tracking-[0.24em] text-blue-100">Patient Command Center</span>
              </div>
              <h1 className="max-w-xl text-4xl font-extrabold leading-tight tracking-tight text-white">
                {patient.name}'s care record is ready for review.
              </h1>
              <p className="mt-5 max-w-2xl text-sm font-medium leading-7 text-slate-300">
                Longitudinal conditions, medication context, and recent clinical history are arranged for quick scanning while preserving your existing consent and archive logic.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/consultation/start" className="btn-primary bg-white text-slate-950 hover:bg-slate-100">
                  Start Consultation
                  <ArrowUpRight size={18} />
                </Link>
                <Link href="/history" className="btn-secondary border-white/10 bg-white/10 text-white hover:bg-white/15">
                  View Archive
                </Link>
              </div>
            </div>
          </div>

          <div className="grid content-between gap-6 p-8 md:p-10">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-500">
                <User size={30} />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">{patient.name}</h2>
                <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-400">
                  Patient ID: {patient.id.slice(0, 8).toUpperCase()}
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">Care Snapshot</h3>
                <span className="rounded-lg bg-white px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">Live</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Age / Gender</p>
                  <p className="mt-1 text-sm font-extrabold capitalize text-slate-900">{patient.age}Y / {patient.gender}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Medication Count</p>
                  <p className="mt-1 text-sm font-extrabold text-slate-900">
                    {patient.medicalRecord.medications.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Last Visit</p>
                  <p className="mt-1 text-sm font-extrabold text-slate-900">{formatVisitDate(lastVisit?.created_at)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Schedule Follow-up</p>
                  <p className="mt-1 text-sm font-extrabold text-primary">{scheduledFollowUp}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card title="Memory Sources" icon={Database} subtitle="Records reconciled across institutions">
          <div className="mt-4 space-y-3">
            {(patient.sources ?? []).slice(0, 4).map((source) => (
              <div key={source.id} className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div>
                  <p className="text-sm font-extrabold text-slate-900">{source.name}</p>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{source.kind} / {source.recordCount} records</p>
                </div>
                <Badge variant="info">{formatDate(source.lastSync)}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Consent Governance" icon={LockKeyhole} subtitle="Patient-owned access controls">
          <div className="mt-4 space-y-3">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Default boundary</p>
              <p className="mt-2 text-sm font-extrabold text-slate-900">Consent checked from each consultation request</p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">External AI transfer</p>
              <p className="mt-2 text-sm font-extrabold text-emerald-600">No configured transfer route</p>
            </div>
          </div>
        </Card>

        <Card title="Governance Audit" icon={ShieldCheck} subtitle="Who accessed the memory layer">
          <div className="mt-4 space-y-3">
            {accessLogs.length > 0 ? accessLogs.slice(0, 3).map((log) => (
              <div key={log.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-sm font-extrabold text-slate-900">{log.accessor_name}</p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-400">{log.access_type} / {formatDate(log.created_at)}</p>
              </div>
            )) : (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-sm font-extrabold text-slate-900">No external access yet</p>
                <p className="mt-1 text-xs font-medium text-slate-500">New consultations will appear here with purpose and access mode.</p>
              </div>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="premium-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Glycemic Index</p>
            <button onClick={() => startMetricEdit("glucose")} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:text-primary">
              <PencilLine size={15} />
            </button>
          </div>
          {editingMetric === "glucose" ? (
            <div className="space-y-4">
              <input
                autoFocus
                value={vitalForm.glucose}
                onChange={(event) => setVitalForm((current) => ({ ...current, glucose: event.target.value }))}
                inputMode="numeric"
                placeholder="Glucose mg/dL"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
              />
              <div className="flex gap-3">
                <button onClick={saveVitals} disabled={savingVitals || !vitalForm.glucose} className="btn-primary !px-4 !py-2 !text-xs">
                  <Save size={14} />
                  {savingVitals ? "Saving" : "Save"}
                </button>
                <button onClick={() => setEditingMetric(null)} className="btn-secondary !px-4 !py-2 !text-xs">Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight text-slate-900">{latestGlucose?.value || "--"}</span>
                <span className="text-sm font-semibold text-slate-400">mg/dL</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-blue-50 px-2 py-1 text-[10px] font-bold text-blue-600">Manual record</span>
                <span className="text-[10px] font-medium text-slate-400">{formatVitalTime(latestGlucose?.timestamp)}</span>
              </div>
            </>
          )}
        </div>

        <div className="premium-card">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Arterial Pressure</p>
            <button onClick={() => startMetricEdit("bp")} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:text-primary">
              <PencilLine size={15} />
            </button>
          </div>
          {editingMetric === "bp" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <input
                  autoFocus
                  value={vitalForm.systolic}
                  onChange={(event) => setVitalForm((current) => ({ ...current, systolic: event.target.value }))}
                  inputMode="numeric"
                  placeholder="Systolic"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                />
                <input
                  value={vitalForm.diastolic}
                  onChange={(event) => setVitalForm((current) => ({ ...current, diastolic: event.target.value }))}
                  inputMode="numeric"
                  placeholder="Diastolic"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                />
              </div>
              <div className="flex gap-3">
                <button onClick={saveVitals} disabled={savingVitals || !vitalForm.systolic || !vitalForm.diastolic} className="btn-primary !px-4 !py-2 !text-xs">
                  <Save size={14} />
                  {savingVitals ? "Saving" : "Save"}
                </button>
                <button onClick={() => setEditingMetric(null)} className="btn-secondary !px-4 !py-2 !text-xs">Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-baseline gap-2">
                <span className="text-3xl font-extrabold tracking-tight text-slate-900">
                  {latestBp ? `${latestBp.systolic}/${latestBp.diastolic}` : "--"}
                </span>
                <span className="text-sm font-semibold text-slate-400">mmHg</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="rounded-lg bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-600">Manual record</span>
                <span className="text-[10px] font-medium text-slate-400">{formatVitalTime(latestBp?.timestamp)}</span>
              </div>
            </>
          )}
        </div>

      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card
          title="Active Conditions"
          icon={Activity}
          subtitle="Persistent clinical diagnoses"
          action={
            <button onClick={() => startListEdit("conditions")} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:text-primary">
              <PencilLine size={15} />
            </button>
          }
        >
          <div className="mt-2">
            {editingList === "conditions" ? (
              <div className="space-y-4">
                <textarea
                  autoFocus
                  value={listDraft}
                  onChange={(event) => setListDraft(event.target.value)}
                  placeholder="Asthma, Prediabetes"
                  className="min-h-24 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                />
                <div className="flex gap-3">
                  <button onClick={saveMedicalList} disabled={savingList} className="btn-primary !px-4 !py-2 !text-xs">
                    <Save size={14} />
                    {savingList ? "Saving" : "Save"}
                  </button>
                  <button onClick={() => setEditingList(null)} className="btn-secondary !px-4 !py-2 !text-xs">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {patient.medicalRecord.conditions.map((condition) => (
                  <Badge key={condition} variant="warning">{condition}</Badge>
                ))}
              </div>
            )}
          </div>
        </Card>
        <Card
          title="Medication Protocol"
          icon={ClipboardList}
          subtitle="Current therapeutic regimen"
          action={
            <button onClick={() => startListEdit("medications")} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:text-primary">
              <PencilLine size={15} />
            </button>
          }
        >
          <div className="mt-2">
            {editingList === "medications" ? (
              <div className="space-y-4">
                <textarea
                  autoFocus
                  value={listDraft}
                  onChange={(event) => setListDraft(event.target.value)}
                  placeholder="Albuterol, Metformin"
                  className="min-h-24 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                />
                <div className="flex gap-3">
                  <button onClick={saveMedicalList} disabled={savingList} className="btn-primary !px-4 !py-2 !text-xs">
                    <Save size={14} />
                    {savingList ? "Saving" : "Save"}
                  </button>
                  <button onClick={() => setEditingList(null)} className="btn-secondary !px-4 !py-2 !text-xs">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {patient.medicalRecord.medications.map((medication) => (
                  <Badge key={medication} variant="info">{medication}</Badge>
                ))}
              </div>
            )}
          </div>
        </Card>
        <Card
          title="Allergies"
          icon={AlertTriangle}
          subtitle="Known sensitivities and reactions"
          action={
            <button onClick={() => startListEdit("allergies")} className="rounded-lg border border-slate-200 p-2 text-slate-400 transition-colors hover:text-primary">
              <PencilLine size={15} />
            </button>
          }
        >
          <div className="mt-2">
            {editingList === "allergies" ? (
              <div className="space-y-4">
                <textarea
                  autoFocus
                  value={listDraft}
                  onChange={(event) => setListDraft(event.target.value)}
                  placeholder="Penicillin, Dust pollen mix"
                  className="min-h-24 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                />
                <div className="flex gap-3">
                  <button onClick={saveMedicalList} disabled={savingList} className="btn-primary !px-4 !py-2 !text-xs">
                    <Save size={14} />
                    {savingList ? "Saving" : "Save"}
                  </button>
                  <button onClick={() => setEditingList(null)} className="btn-secondary !px-4 !py-2 !text-xs">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2.5">
                {patient.medicalRecord.allergies.length > 0 ? (
                  patient.medicalRecord.allergies.map((allergy) => (
                    <Badge key={allergy} variant="danger">{allergy}</Badge>
                  ))
                ) : (
                  <p className="text-xs font-medium text-slate-400">No allergies recorded.</p>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
              <HistoryIcon size={14} />
              Clinical Archive
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">Recent Care Timeline</h2>
            <p className="mt-1 text-xs font-medium text-slate-500">
              Showing last 6 months by default. Use the filter to view older records.
            </p>
          </div>
          <div className="flex w-full flex-col gap-3 md:w-auto md:flex-row">
            <div className="relative w-full md:w-80">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search visits, doctors, facilities..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-4 text-sm font-semibold outline-none transition-all focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
              />
            </div>
            <button
              onClick={() => setHistoryRange((current) => (current === "recent" ? "all" : "recent"))}
              className="btn-secondary whitespace-nowrap !px-4"
            >
              <Filter size={16} />
              {historyRange === "recent" ? "Show All" : "Last 6 Months"}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left">
            <thead className="bg-slate-50">
              <tr>
                {historyHeaders.map((header) => (
                  <th key={header.key} className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                    <button className="flex items-center gap-2 hover:text-slate-900" onClick={() => toggleSort(header.key)}>
                      {header.label}
                      {sortKey === header.key && (sortDirection === "asc" ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
                    </button>
                  </th>
                ))}
                <th className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-slate-500">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredHistory.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-6 py-5 text-sm font-bold text-slate-900">
                    <span className="inline-flex items-center gap-2">
                      <CalendarDays size={15} className="text-slate-400" />
                      {formatDate(item.created_at)}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-6 py-5 text-sm font-semibold text-slate-700">{item.doctor_name}</td>
                  <td className="whitespace-nowrap px-6 py-5 text-sm font-semibold text-slate-500">{item.hospital_name}</td>
                  <td className="px-6 py-5 text-sm font-medium leading-6 text-slate-500">{shortReviewSummary(item.summary)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
