"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Card, Badge } from "@/components/ui";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import type { BPReading, ConsentScope, ConsultationRecord, GlucoseReading, RiskItem, PatientData } from "@/lib/types";
import { Brain, Activity, ArrowLeft, ClipboardList, ShieldAlert, Sparkles, CheckCircle2, AlertTriangle, Save, Database, GitBranch } from "lucide-react";

type PatientResponse = {
  patient: PatientData;
  filteredSensitive: boolean;
};

type RiskData = {
  critical: RiskItem[];
  treatmentFailures: RiskItem[];
  stable: RiskItem[];
};

type SessionDraft = {
  id?: string;
  ai_summary?: string;
  doctor_notes?: string;
  insights?: {
    diagnosis?: string;
    plan?: string;
    prescriptions?: string[];
  };
};

const memoryTypeLabel: Record<string, string> = {
  condition: "Conditions",
  medication: "Medications",
  allergy: "Allergies",
  lab: "Recent Labs",
  visit: "Recent Visits",
  risk: "Risks"
};

function consentQuery(record: ConsultationRecord) {
  const scopes = record.consent.scopes?.length ? `&scopes=${record.consent.scopes.join(",")}` : "";
  return `consent=${record.consent.mode}${scopes}`;
}

function canViewScope(record: ConsultationRecord | undefined, scope: ConsentScope) {
  if (!record) return false;
  return record.consent.mode === "full" || Boolean(record.consent.scopes?.includes(scope));
}

function groupedMemory(patient: PatientData) {
  const seen = new Set<string>();
  return (patient.memoryGraph ?? []).reduce<Record<string, string[]>>((groups, node) => {
    const key = `${node.type}-${node.label.toLowerCase()}`;
    if (seen.has(key)) return groups;
    seen.add(key);

    const label = memoryTypeLabel[node.type] ?? "Other";
    groups[label] = [...(groups[label] ?? []), node.label];
    return groups;
  }, {});
}

function DoctorCaseContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [record, setRecord] = useState<ConsultationRecord | undefined>();
  const [data, setData] = useState<PatientResponse | null>(null);
  const [summary, setSummary] = useState("");
  const [risks, setRisks] = useState<RiskData>({ critical: [], treatmentFailures: [], stable: [] });
  const [notes, setNotes] = useState("");
  const [scribeNotes, setScribeNotes] = useState("");
  const [diagnosisReview, setDiagnosisReview] = useState("");
  const [carePlan, setCarePlan] = useState("");
  const [prescriptionDraft, setPrescriptionDraft] = useState("");
  const [pendingPrescriptions, setPendingPrescriptions] = useState<string[]>([]);
  const [savingReview, setSavingReview] = useState(false);
  const [reviewStatus, setReviewStatus] = useState("Review draft ready.");
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [loadingSave, setLoadingSave] = useState(false);

  const [scribeSuggestions, setScribeSuggestions] = useState<any>(null);
  const [loadingScribe, setLoadingScribe] = useState(false);
  const [vitalForm, setVitalForm] = useState({ systolic: "", diastolic: "", glucose: "" });
  const [savingVitals, setSavingVitals] = useState(false);

  const loadCurrentCase = useCallback(async () => {
    const id = searchParams.get("id");
    if (!id || !isSupabaseConfigured || !supabase) return;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;

    const { data: con } = await supabase
      .from("consultations")
      .select("*")
      .eq("id", id)
      .single();
    
    if (con) {
      setRecord(con as ConsultationRecord);
      const patientHeaders: Record<string, string> = token ? { Authorization: token } : {};
      const currentRecord = con as ConsultationRecord;
      const patientResponse = await fetch(`/api/patient?patientId=${con.patient_id}&${consentQuery(currentRecord)}`, {
        headers: patientHeaders
      });
      const nextData = await patientResponse.json();
      setData(nextData);

      const [summaryRes, riskRes, sessionRes] = await Promise.all([
        fetch(`/api/summary?patientId=${con.patient_id}&${consentQuery(currentRecord)}`, { headers: patientHeaders }),
        fetch(`/api/risk?patientId=${con.patient_id}&${consentQuery(currentRecord)}`, { headers: patientHeaders }),
        supabase
          .from("consultation_sessions")
          .select("*")
          .eq("consultation_id", con.id)
          .order("started_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      ]);

      const summaryData = await summaryRes.json();
      const riskData = await riskRes.json();
      const draft = sessionRes.data as SessionDraft | null;
      setSummary(draft?.ai_summary || summaryData.summary || "");
      setRisks(riskData.risks || { critical: [], treatmentFailures: [], stable: [] });
      setNotes(draft?.doctor_notes ?? "");
      setDiagnosisReview(draft?.insights?.diagnosis ?? "");
      setCarePlan(draft?.insights?.plan ?? "");
      setPendingPrescriptions(draft?.insights?.prescriptions ?? []);
    }
  }, [searchParams]);

  useEffect(() => {
    loadCurrentCase();
  }, [loadCurrentCase]);

  useEffect(() => {
    const id = searchParams.get("id");
    if (!id || !record?.patient_id || !isSupabaseConfigured || !supabase) return;
    const realtimeClient = supabase;

    const channel = realtimeClient
      .channel(`doctor-case-${id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "consultations", filter: `id=eq.${id}` }, loadCurrentCase)
      .on("postgres_changes", { event: "*", schema: "public", table: "medical_records", filter: `patient_id=eq.${record.patient_id}` }, loadCurrentCase)
      .on("postgres_changes", { event: "*", schema: "public", table: "history", filter: `patient_id=eq.${record.patient_id}` }, loadCurrentCase)
      .on("postgres_changes", { event: "*", schema: "public", table: "access_logs", filter: `patient_id=eq.${record.patient_id}` }, loadCurrentCase)
      .subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, [loadCurrentCase, record?.patient_id, searchParams]);

  async function startAnalysis() {
    if (!record || !supabase) return;
    setLoadingAnalysis(true);
    
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
    const headers: Record<string, string> = token ? { Authorization: token } : {};

    const [summaryRes, riskRes] = await Promise.all([
      fetch(`/api/summary?patientId=${record.patient_id}&${consentQuery(record)}`, { headers }),
      fetch(`/api/risk?patientId=${record.patient_id}&${consentQuery(record)}`, { headers })
    ]);

    const summaryData = await summaryRes.json();
    const riskData = await riskRes.json();
    
    setSummary(summaryData.summary);
    setRisks(riskData.risks || { critical: [], treatmentFailures: [], stable: [] });
    setLoadingAnalysis(false);
  }

  async function runScribe() {
    if (!scribeNotes || !data) return;
    setLoadingScribe(true);
    try {
      const res = await fetch("/api/ai/scribe", {
        method: "POST",
        body: JSON.stringify({ notes: scribeNotes, currentRecord: data.patient.medicalRecord })
      });
      setScribeSuggestions(await res.json());
    } finally {
      setLoadingScribe(false);
    }
  }

  async function applyUpdates() {
    if (!data || !scribeSuggestions || !supabase) return;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
    const headers: Record<string, string> = token ? { Authorization: token } : {};
    const result = await fetch("/api/patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        patientId: data.patient.id,
        addConditions: scribeSuggestions.newConditions ?? [],
        addAllergies: scribeSuggestions.newAllergies ?? [],
        addMedications: scribeSuggestions.newMedications ?? [],
        removeMedications: scribeSuggestions.removedMedications ?? []
      })
    });

    if (result.ok) {
      setScribeSuggestions(null);
      await loadCurrentCase();
    }
  }

  function addPrescription() {
    const value = prescriptionDraft.trim();
    if (!value) return;
    setPendingPrescriptions((current) => [...new Set([...current, value])]);
    setPrescriptionDraft("");
  }

  function removePrescription(value: string) {
    setPendingPrescriptions((current) => current.filter((item) => item !== value));
  }

  async function saveReviewDraft() {
    if (!record || !data || !supabase) return false;
    setSavingReview(true);
    setReviewStatus("Saving review...");

    const { data: existing } = await supabase
      .from("consultation_sessions")
      .select("id")
      .eq("consultation_id", record.id)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const payload = {
      consultation_id: record.id,
      ai_summary: summary,
      risks,
      insights: {
        diagnosis: diagnosisReview,
        plan: carePlan,
        prescriptions: pendingPrescriptions
      },
      doctor_notes: notes,
      started_at: new Date().toISOString()
    };

    const result = existing?.id
      ? await supabase.from("consultation_sessions").update(payload).eq("id", existing.id)
      : await supabase.from("consultation_sessions").insert(payload);

    if (result.error) {
      setReviewStatus(`Save failed: ${result.error.message}`);
      setSavingReview(false);
      return false;
    }

    if (pendingPrescriptions.length > 0) {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
      const headers: Record<string, string> = token ? { Authorization: token } : {};
      await fetch("/api/patient", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ patientId: data.patient.id, addMedications: pendingPrescriptions })
      });
    }

    setReviewStatus("Review, plan, and prescriptions saved.");
    setSavingReview(false);
    await loadCurrentCase();
    return true;
  }

  async function saveDoctorVitals() {
    if (!data || !supabase) return;
    setSavingVitals(true);

    const timestamp = new Date().toISOString();
    const bpReading: BPReading | undefined =
      vitalForm.systolic && vitalForm.diastolic
        ? {
            systolic: Number(vitalForm.systolic),
            diastolic: Number(vitalForm.diastolic),
            timestamp,
            source: "doctor"
          }
        : undefined;
    const glucoseReading: GlucoseReading | undefined = vitalForm.glucose
      ? {
          value: Number(vitalForm.glucose),
          unit: "mg/dL",
          timestamp,
          source: "doctor"
        }
      : undefined;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token ? `Bearer ${sessionData.session.access_token}` : null;
    const headers: Record<string, string> = token ? { Authorization: token } : {};

    await fetch("/api/patient", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ patientId: data.patient.id, bpReading, glucoseReading })
    });

    setData((current) => {
      if (!current) return current;
      return {
        ...current,
        patient: {
          ...current.patient,
          medicalRecord: {
            ...current.patient.medicalRecord,
            bp_readings: bpReading
              ? [bpReading, ...(current.patient.medicalRecord.bp_readings ?? [])]
              : current.patient.medicalRecord.bp_readings,
            glucose_readings: glucoseReading
              ? [glucoseReading, ...(current.patient.medicalRecord.glucose_readings ?? [])]
              : current.patient.medicalRecord.glucose_readings
          }
        }
      };
    });

    setVitalForm({ systolic: "", diastolic: "", glucose: "" });
    setSavingVitals(false);
  }

  async function endConsultation() {
    if (!record || !data || !supabase) return;
    setLoadingSave(true);
    
    const finalSummary = summary || `Consultation completed for ${data.patient.name}.`;
    const { data: doctor } = await supabase
      .from("doctors")
      .select("name, hospital")
      .eq("id", record.doctor_id)
      .maybeSingle();

    const saved = await saveReviewDraft();
    if (!saved) {
      setLoadingSave(false);
      return;
    }
    await supabase.from("consultations").update({ status: "completed" }).eq("id", record.id);
    await supabase.from("history").insert({
      patient_id: record.patient_id,
      doctor_name: doctor?.name ?? "Unknown doctor",
      hospital_name: doctor?.hospital ?? "Unknown hospital",
      summary: [
        finalSummary,
        diagnosisReview ? `Diagnosis review: ${diagnosisReview}` : "",
        carePlan ? `Care plan: ${carePlan}` : "",
        pendingPrescriptions.length ? `Prescriptions: ${pendingPrescriptions.join(", ")}` : "",
        notes ? `Notes: ${notes}` : ""
      ].filter(Boolean).join(" ")
    });

    await supabase.from("access_logs").insert({
      patient_id: record.patient_id,
      accessor_name: doctor?.name ?? "Unknown doctor",
      accessor_role: "Doctor",
      access_type: record.consent.mode === 'full' ? 'full_read' : 'restricted_read',
      purpose: "Completed Consultation & Record Update"
    });

    await supabase.from("notifications").insert({
      patient_id: record.patient_id,
      message: "Your consultation session has ended and the doctor review was saved.",
      status: "unread"
    });

    router.push("/doctor");
  }

  if (!record || !data) return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
      <div className="h-12 w-12 border-4 border-primary border-t-transparent animate-spin rounded-full" />
      <p className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Synchronizing Patient Case...</p>
    </div>
  );

  const memoryGroups = groupedMemory(data.patient);

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-10">
      <header className="flex flex-col gap-4 border-b border-slate-100 pb-5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
           <Link href="/doctor" className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-400 shadow-sm transition-all hover:border-primary hover:text-primary">
             <ArrowLeft size={19} />
           </Link>
           <div>
             <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{data.patient.name}</h1>
             <div className="mt-2 flex flex-wrap items-center gap-2">
               <Badge variant="info">Case ID: {record.id.slice(0, 8).toUpperCase()}</Badge>
               <span className="text-[11px] font-bold text-slate-400 uppercase tracking-widest">Consent: {record.consent.mode}</span>
             </div>
           </div>
        </div>
        <div className="flex gap-4">
           <Badge variant={record.status === 'pending' ? 'warning' : 'success'}>
             Status: {record.status.toUpperCase()}
           </Badge>
        </div>
      </header>

      <div className="space-y-5">
          <Card
            title="Local Care Memory Brief"
            icon={Brain}
            subtitle="Consent-filtered summary and risk signals"
            action={
              <button
                onClick={startAnalysis}
                disabled={loadingAnalysis}
                className="btn-primary !px-4 !py-2 !text-xs"
              >
                <Sparkles size={14} />
                {loadingAnalysis ? "Processing" : "Run Agents"}
              </button>
            }
          >
            <div className="mt-3 space-y-3">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                {summary ? (
                  <p className="text-sm font-medium leading-6 text-slate-700">{summary}</p>
                ) : (
                  <p className="py-4 text-center text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
                    Awaiting local agent run
                  </p>
                )}
              </div>


              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div className="rounded-xl border border-rose-100 bg-rose-50 p-3">
                  <div className="mb-2 flex items-center gap-2 text-rose-600">
                    <ShieldAlert size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Risks</span>
                  </div>
                  <div className="space-y-2">
                    {risks.critical.length > 0 ? risks.critical.map((risk) => (
                      <p key={risk.id} className="truncate text-xs font-bold text-slate-700">- {risk.title}</p>
                    )) : <p className="text-xs text-slate-500">None detected</p>}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-3">
                  <div className="mb-2 flex items-center gap-2 text-amber-600">
                    <AlertTriangle size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Failures</span>
                  </div>
                  <div className="space-y-2">
                    {risks.treatmentFailures.length > 0 ? risks.treatmentFailures.map((risk) => (
                      <p key={risk.id} className="truncate text-xs font-bold text-slate-700">- {risk.title}</p>
                    )) : <p className="text-xs text-slate-500">None detected</p>}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-100 bg-emerald-50 p-3">
                  <div className="mb-2 flex items-center gap-2 text-emerald-600">
                    <CheckCircle2 size={16} />
                    <span className="text-[10px] font-black uppercase tracking-widest">Stable</span>
                  </div>
                  <div className="space-y-2">
                    {risks.stable.length > 0 ? risks.stable.map((risk) => (
                      <p key={risk.id} className="truncate text-xs font-bold text-slate-700">- {risk.title}</p>
                    )) : <p className="text-xs text-slate-500">Nominal state</p>}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Previous Encounters" icon={ClipboardList} subtitle="Consented visit history only">
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {(data.patient.history ?? []).slice(0, 4).map((item) => (
                  <div key={item.id} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <p className="text-sm font-extrabold text-slate-900">{item.doctor_name}</p>
                      <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        {new Date(item.created_at).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{item.hospital_name}</p>
                    <p className="mt-3 text-xs font-medium leading-relaxed text-slate-600">{item.summary}</p>
                  </div>
                ))}
                {!canViewScope(record, "history") && (
                  <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                    <p className="text-sm font-extrabold text-amber-800">Previous visits withheld by patient consent.</p>
                    <p className="mt-2 text-xs font-medium text-amber-700">Ask the patient to share the history scope if longitudinal visit notes are required.</p>
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card title="Doctor Review & Prescriptions" icon={Save} subtitle="Persist review notes, plan, and medication updates">
            <div className="mt-3 space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Diagnosis review</label>
                  <textarea
                    value={diagnosisReview}
                    onChange={(event) => setDiagnosisReview(event.target.value)}
                    placeholder="Enter working diagnosis or clinical impression..."
                    className="mt-2 min-h-20 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Care plan</label>
                  <textarea
                    value={carePlan}
                    onChange={(event) => setCarePlan(event.target.value)}
                    placeholder="Enter follow-up plan, monitoring, tests, referrals..."
                    className="mt-2 min-h-20 w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm font-medium outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Prescriptions / medications</label>
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    value={prescriptionDraft}
                    onChange={(event) => setPrescriptionDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addPrescription();
                      }
                    }}
                    placeholder="e.g. Budesonide inhaler 200 mcg BID"
                    className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                  />
                  <button onClick={addPrescription} className="btn-secondary whitespace-nowrap !px-5">
                    Add
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[...(data.patient.medicalRecord.medications ?? []), ...pendingPrescriptions].map((item) => (
                    <button
                      key={item}
                      onClick={() => pendingPrescriptions.includes(item) && removePrescription(item)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-bold ${
                        pendingPrescriptions.includes(item)
                          ? "border-primary/20 bg-primary/10 text-primary"
                          : "border-slate-200 bg-white text-slate-500"
                      }`}
                    >
                      {pendingPrescriptions.includes(item) ? `+ ${item}` : item}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                className="min-h-24 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-medium outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                placeholder="Doctor review notes for this consultation..."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{reviewStatus}</p>
                <button onClick={saveReviewDraft} disabled={savingReview} className="btn-primary !px-8">
                  <Save size={16} />
                  {savingReview ? "Saving" : "Save Review"}
                </button>
              </div>
            </div>
          </Card>

          <Card title="Key Patient Memory" icon={GitBranch} subtitle="Grouped clinical context from consented records">
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
              {Object.entries(memoryGroups).map(([group, values]) => (
                <div key={group} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{group}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {values.slice(0, 5).map((value) => (
                      <Badge key={value} variant={group === "Allergies" ? "danger" : group === "Recent Labs" ? "info" : "default"}>
                        {value}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
              {Object.keys(memoryGroups).length === 0 && (
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                  <p className="text-sm font-extrabold text-amber-800">No consented memory items available.</p>
                  <p className="mt-2 text-xs font-medium text-amber-700">Ask the patient to share additional scopes if more context is needed.</p>
                </div>
              )}
            </div>
          </Card>

          <Card title="Treatment Response Memory" icon={Database} subtitle="Prior outcomes that prevent repeated ineffective care">
            <div className="mt-3 space-y-3">
              {(data.patient.treatmentResponses ?? []).length > 0 ? (
                (data.patient.treatmentResponses ?? []).map((item) => (
                  <div key={`${item.medication}-${item.date}`} className="rounded-xl border border-slate-100 bg-slate-50 p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <h4 className="text-sm font-extrabold text-slate-900">{item.medication}</h4>
                        <p className="text-xs font-medium text-slate-500">{item.indication}</p>
                      </div>
                      <Badge variant={item.response === "effective" ? "success" : item.response === "partial" ? "warning" : "danger"}>{item.response}</Badge>
                    </div>
                    <p className="mt-3 text-xs font-medium leading-relaxed text-slate-600">{item.outcome}</p>
                    <p className="mt-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">{item.source}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-amber-100 bg-amber-50 p-4">
                  <p className="text-sm font-extrabold text-amber-800">
                    {canViewScope(record, "history") && canViewScope(record, "medications")
                      ? "No prior treatment-response pattern found."
                      : "Treatment-response history withheld by patient consent."}
                  </p>
                  <p className="mt-2 text-xs font-medium leading-relaxed text-amber-700">
                    {canViewScope(record, "history") && canViewScope(record, "medications")
                      ? "This section will populate when prior records mention medication outcomes."
                      : "The doctor can add new prescriptions, but cannot view hidden medication or history data."}
                  </p>
                </div>
              )}
            </div>
          </Card>

          <Card title="Consented Clinical Data" icon={ClipboardList} subtitle="Only patient-approved scopes are visible">
            <div className="mt-3 grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="space-y-5">
                <div>
                  <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                    <div className="w-1.5 h-1.5 bg-primary rounded-full" />
                    Medical Conditions
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {data.patient.medicalRecord.conditions?.map(c => <Badge key={c} variant="warning">{c}</Badge>)}
                    {!canViewScope(record, "conditions") && <Badge variant="warning">Withheld by consent</Badge>}
                    {canViewScope(record, "conditions") && data.patient.medicalRecord.conditions.length === 0 && <Badge>None recorded</Badge>}
                  </div>
                </div>
                <div>
                  <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                    <div className="w-1.5 h-1.5 bg-primary rounded-full" />
                    Allergies & Sensitivities
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {data.patient.medicalRecord.allergies?.map(a => <Badge key={a} variant="danger">{a}</Badge>)}
                    {!canViewScope(record, "allergies") && <Badge variant="warning">Withheld by consent</Badge>}
                    {canViewScope(record, "allergies") && data.patient.medicalRecord.allergies.length === 0 && <Badge>None recorded</Badge>}
                  </div>
                </div>
              </div>
              <div className="space-y-5">
                <div>
                  <h4 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400">
                    <div className="w-1.5 h-1.5 bg-primary rounded-full" />
                    Today's Vitals Update
                  </h4>
                  {(!canViewScope(record, "vitals") || !canViewScope(record, "labs")) && (
                    <p className="mt-3 text-xs font-bold text-amber-700">
                      Some biometrics are withheld by patient consent.
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      value={vitalForm.systolic}
                      onChange={(event) => setVitalForm((current) => ({ ...current, systolic: event.target.value }))}
                      inputMode="numeric"
                      placeholder="Systolic"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                    />
                    <input
                      value={vitalForm.diastolic}
                      onChange={(event) => setVitalForm((current) => ({ ...current, diastolic: event.target.value }))}
                      inputMode="numeric"
                      placeholder="Diastolic"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                    />
                    <input
                      value={vitalForm.glucose}
                      onChange={(event) => setVitalForm((current) => ({ ...current, glucose: event.target.value }))}
                      inputMode="numeric"
                      placeholder="Glucose"
                      className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                    />
                    <button
                      onClick={saveDoctorVitals}
                      disabled={savingVitals || (!vitalForm.systolic && !vitalForm.diastolic && !vitalForm.glucose)}
                      className="btn-primary w-full !px-4 !py-2.5 !text-xs sm:col-span-2"
                    >
                      <Save size={14} />
                      {savingVitals ? "Saving" : "Save"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <Card title="Notes Update Helper" icon={Activity} subtitle="Paste visit notes to find record updates">
            <div className="mt-3 space-y-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                <p className="text-sm font-extrabold text-slate-900">What this does</p>
                <p className="mt-1 text-xs font-medium leading-relaxed text-slate-600">
                  Paste the doctor's notes here after the visit. The helper looks for new conditions, allergies, medications, or stopped medications, then lets you review them before saving.
                </p>
              </div>
              <textarea 
                className="min-h-32 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm font-medium text-slate-900 outline-none transition-all placeholder:text-slate-400 focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                placeholder="Paste visit notes here, for example: started budesonide inhaler, stopped ibuprofen, penicillin allergy confirmed..."
                value={scribeNotes}
                onChange={(e) => setScribeNotes(e.target.value)}
              />
              
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest max-w-sm">
                   You stay in control: nothing is saved until you review and commit the proposed updates.
                </p>
                <button 
                  onClick={runScribe}
                  disabled={loadingScribe || !scribeNotes}
                  className="btn-secondary !bg-primary !text-white !border-none !px-8"
                >
                  <Sparkles size={16} />
                  {loadingScribe ? "Checking..." : "Find Updates"}
                </button>
              </div>

              {scribeSuggestions && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 animate-in fade-in slide-in-from-top-4 duration-500">
                  <h4 className="mb-4 flex items-center gap-2 text-sm font-extrabold text-slate-900">
                     <Brain size={18} className="text-primary" />
                     Suggested Record Updates
                  </h4>
                  <div className="mb-5 grid grid-cols-1 gap-5 md:grid-cols-2">
                    <div>
                      <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-3">Additions</h5>
                      <div className="flex flex-wrap gap-2">
                        {scribeSuggestions.newConditions?.map((c: string) => <Badge key={c} variant="warning">+ {c}</Badge>)}
                        {scribeSuggestions.newMedications?.map((m: string) => <Badge key={m} variant="info">+ {m}</Badge>)}
                      </div>
                    </div>
                    <div>
                      <h5 className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-3">Removals</h5>
                      <div className="flex flex-wrap gap-2">
                        {scribeSuggestions.removedMedications?.map((m: string) => <Badge key={m} variant="danger">- {m}</Badge>)}
                      </div>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button onClick={applyUpdates} className="btn-primary !px-10">
                      Save Suggested Updates
                    </button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        <Card title="Finish Consultation" icon={CheckCircle2} subtitle="Save the completed review to the patient history">
          <div className="mt-3 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <p className="text-xs font-medium leading-relaxed text-slate-500">
              Use this after the review, prescriptions, vitals, and note updates are complete.
            </p>
            <button
              onClick={endConsultation}
              disabled={loadingSave}
              className="btn-primary !px-8 !py-3"
            >
              <CheckCircle2 size={18} />
              {loadingSave ? "Finalizing..." : "Complete Consultation"}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function DoctorCasePage() {
  return (
    <Suspense fallback={<div>Loading case...</div>}>
      <DoctorCaseContent />
    </Suspense>
  );
}
