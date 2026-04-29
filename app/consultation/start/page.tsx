"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card, Toggle, Badge } from "@/components/ui";
import { createConsultation, getDoctors } from "@/lib/supabaseData";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { getProfileSettings } from "@/lib/profileSettings";
import type { ConsentMode, ConsentScope, Doctor } from "@/lib/types";
import { Stethoscope, Shield, Users, ChevronRight, Check, ArrowLeft, Activity } from "lucide-react";
import Link from "next/link";

export default function StartConsultationPage() {
  const router = useRouter();
  const [patientId, setPatientId] = useState("");
  const [consent, setConsent] = useState<ConsentMode>("full");
  const [scopes, setScopes] = useState<ConsentScope[]>(["demographics", "conditions", "medications", "vitals", "history"]);
  const [availableDoctors, setAvailableDoctors] = useState<Doctor[]>([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    if (session) {
      const user = JSON.parse(session) as { id?: string; patientId?: string };
      if (user.patientId) setPatientId(user.patientId);

      async function loadProfileDefaults() {
        const settings = await getProfileSettings(isSupabaseConfigured ? supabase : null, user.id);
        setConsent(settings.autoShareHistory ? "full" : "hideSensitive");
      }

      loadProfileDefaults();
    }

    async function loadDoctors() {
      if (!isSupabaseConfigured || !supabase) return;
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token ? `Bearer ${data.session.access_token}` : null;
      const docs = await getDoctors(token);
      setAvailableDoctors(docs);
      if (docs.length > 0) setSelectedDoctorId(docs[0].id);
    }
    loadDoctors();
  }, []);

  async function sendRequest() {
    if (!selectedDoctorId || !patientId || !isSupabaseConfigured || !supabase) return;
    setLoading(true);
    
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token ? `Bearer ${data.session.access_token}` : null;
      
      await createConsultation({
        patient_id: patientId,
        doctor_id: selectedDoctorId,
        status: "pending",
        consent: { mode: consent, scopes: consent === "full" ? undefined : scopes }
      }, token);
      
      router.push("/consultation/status");
    } catch (err) {
      console.error("Failed to create consultation:", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-5xl mx-auto">
      <header className="mb-12">
        <Link href="/dashboard" className="inline-flex items-center gap-2 text-slate-400 font-bold text-xs uppercase tracking-widest mb-6 hover:text-primary transition-colors">
          <ArrowLeft size={14} />
          Back to Overview
        </Link>
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">Start Consultation</h1>
        <p className="text-slate-500 font-medium mt-2">Connect with a certified provider and share your clinical profile securely.</p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-10">
          
          {/* Section: Doctor Selection */}
          <section>
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users size={20} className="text-primary" />
                Select Provider
              </h2>
              <Badge variant="info">{availableDoctors.length} Available</Badge>
            </div>
            <div className="grid grid-cols-1 gap-4">
              {availableDoctors.map((doc) => (
                <button 
                  key={doc.id}
                  onClick={() => setSelectedDoctorId(doc.id)}
                  className={`flex items-center justify-between p-6 rounded-2xl border-2 transition-all group ${
                    selectedDoctorId === doc.id 
                      ? "border-primary bg-primary/5 ring-4 ring-primary/5 shadow-lg shadow-primary/5" 
                      : "border-slate-100 bg-white hover:border-slate-200"
                  }`}
                >
                  <div className="flex items-center gap-6">
                    <div className={`h-16 w-16 rounded-2xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                      selectedDoctorId === doc.id ? "border-primary bg-white text-primary" : "border-slate-50 bg-slate-50 text-slate-400"
                    }`}>
                      {doc.name[4] || "D"}
                    </div>
                    <div className="text-left">
                      <h4 className={`text-base font-extrabold tracking-tight ${selectedDoctorId === doc.id ? "text-slate-900" : "text-slate-500"}`}>{doc.name}</h4>
                      <p className="text-[11px] font-bold text-slate-400 uppercase tracking-widest mt-1 flex items-center gap-2">
                         {doc.specialization}
                         <span className="h-1 w-1 bg-slate-300 rounded-full" />
                         {doc.hospital}
                      </p>
                    </div>
                  </div>
                  {selectedDoctorId === doc.id && (
                    <div className="h-8 w-8 bg-primary rounded-full flex items-center justify-center text-white shadow-lg shadow-primary/20">
                      <Check size={18} strokeWidth={3} />
                    </div>
                  )}
                </button>
              ))}
            </div>
          </section>

          {/* Section: Consent Protocol */}
          <section className="pt-10 border-t border-slate-100">
             <div className="mb-8">
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Shield size={20} className="text-primary" />
                Access Protocol
              </h2>
              <p className="text-xs font-medium text-slate-400 mt-1 uppercase tracking-widest">Select data sharing granularity for this session</p>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <button 
                onClick={() => setConsent("full")}
                className={`p-8 rounded-3xl border-2 text-left transition-all relative overflow-hidden group ${
                  consent === "full" ? "border-primary bg-primary/5 shadow-xl shadow-primary/5" : "border-slate-100 bg-white hover:border-slate-200"
                }`}
              >
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center mb-6 transition-all ${consent === 'full' ? 'bg-primary text-white shadow-lg' : 'bg-slate-100 text-slate-400'}`}>
                  <Activity size={24} />
                </div>
                <h4 className={`text-base font-extrabold tracking-tight mb-3 ${consent === "full" ? "text-slate-900" : "text-slate-500"}`}>Full Disclosure</h4>
                <p className="text-xs text-slate-500 leading-relaxed font-medium">Unrestricted flow of all clinical nodes, biometric telemetry, and historical archives.</p>
              </button>
              <button 
                onClick={() => setConsent("hideSensitive")}
                className={`p-8 rounded-3xl border-2 text-left transition-all relative overflow-hidden group ${
                  consent === "hideSensitive" ? "border-primary bg-primary/5 shadow-xl shadow-primary/5" : "border-slate-100 bg-white hover:border-slate-200"
                }`}
              >
                <div className={`h-12 w-12 rounded-2xl flex items-center justify-center mb-6 transition-all ${consent === 'hideSensitive' ? 'bg-primary text-white shadow-lg' : 'bg-slate-100 text-slate-400'}`}>
                  <Shield size={24} />
                </div>
                <h4 className={`text-base font-extrabold tracking-tight mb-3 ${consent === "hideSensitive" ? "text-slate-900" : "text-slate-500"}`}>Masked Protocol</h4>
                <p className="text-xs text-slate-500 leading-relaxed font-medium">Heuristic filtering of sensitive nodes. Only essential clinical baseline transmitted.</p>
              </button>
            </div>

            {consent === "hideSensitive" && (
              <div className="mt-6 rounded-2xl border border-slate-100 bg-white p-5">
                <p className="mb-4 text-xs font-bold uppercase tracking-widest text-slate-400">Granular shared scopes</p>
                <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                  {(["conditions", "medications", "vitals", "history", "allergies", "labs"] as ConsentScope[]).map((scope) => (
                    <button
                      key={scope}
                      onClick={() =>
                        setScopes((current) =>
                          current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope]
                        )
                      }
                      className={`rounded-xl border px-3 py-3 text-left text-xs font-bold capitalize transition-colors ${
                        scopes.includes(scope)
                          ? "border-primary bg-primary/5 text-primary"
                          : "border-slate-100 bg-slate-50 text-slate-400"
                      }`}
                    >
                      {scope}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT Sidebar: Summary & CTA */}
        <div className="lg:col-span-5">
          <div className="sticky top-32">
            <Card title="Request Summary" icon={Stethoscope}>
               <div className="space-y-8 mt-6">
                 <div className="p-8 rounded-2xl bg-slate-50 border border-slate-100 space-y-6">
                   <div className="flex justify-between items-center pb-4 border-b border-slate-200/60">
                     <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Selected Target</span>
                     <span className="text-sm font-extrabold text-slate-900">{availableDoctors.find(d => d.id === selectedDoctorId)?.name || "Not Selected"}</span>
                   </div>
                   <div className="flex justify-between items-center pb-4 border-b border-slate-200/60">
                     <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Access Mode</span>
                     <Badge variant={consent === 'full' ? 'success' : 'info'}>{consent === 'full' ? 'FULL_ARCHIVE' : 'RESTRICTED_NODES'}</Badge>
                   </div>
                   <div className="flex justify-between items-center">
                     <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Protocol Status</span>
                     <span className="text-xs font-extrabold text-emerald-600 flex items-center gap-1.5 uppercase">
                       <div className="h-1.5 w-1.5 bg-emerald-500 rounded-full animate-pulse" />
                       Ready
                     </span>
                   </div>
                 </div>

                 <button 
                   onClick={sendRequest}
                   disabled={loading || !selectedDoctorId}
                   className="w-full btn-primary !py-5 !text-base shadow-2xl shadow-primary/20 group"
                 >
                   {loading ? "Creating Request..." : "Send Consultation Request"}
                   <ChevronRight size={20} className="group-hover:translate-x-1 transition-transform" />
                 </button>
                 
                 <div className="p-6 rounded-2xl border border-blue-100 bg-blue-50/30 flex gap-4">
                    <Shield size={20} className="text-blue-500 shrink-0" />
                    <p className="text-[10px] font-bold text-blue-700 leading-relaxed uppercase tracking-wider">
                      Request will be stored in the provider queue with the consent mode and scopes selected on this screen.
                    </p>
                 </div>
               </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
