"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, Badge } from "@/components/ui";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import type { ConsultationRecord } from "@/lib/types";
import { 
  Clock as ClockIcon, 
  CheckCircle2 as CheckIcon, 
  XCircle as XIcon, 
  ArrowLeft as BackIcon, 
  Activity as ActivityIcon,
  ShieldCheck as ShieldIcon,
  ChevronRight as NextIcon,
  Info
} from "lucide-react";

export default function ConsultationStatusPage() {
  const [record, setRecord] = useState<ConsultationRecord | undefined>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    if (!session) {
      setLoading(false);
      return;
    }
    const user = JSON.parse(session);
      
    async function loadStatus() {
      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase
          .from("consultations")
          .select("*, doctors(name)")
          .eq("patient_id", user.patientId)
          .order("created_at", { ascending: false })
          .limit(1)
          .single();
          
        if (data) setRecord(data);
      }
      setLoading(false);
    }

    loadStatus();

    if (!isSupabaseConfigured || !supabase || !user.patientId) return;
    const realtimeClient = supabase;

    const channel = realtimeClient
      .channel(`consultation-status-${user.patientId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "consultations", filter: `patient_id=eq.${user.patientId}` }, loadStatus)
      .subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, []);

  const getStatusDisplay = (status: string) => {
    switch (status) {
      case 'pending': return { icon: <ClockIcon className="text-amber-500" />, text: "Link Pending", color: "text-amber-600", border: "border-amber-100", bg: "bg-amber-50", desc: "Your request is being evaluated by the provider. Please remain on this screen." };
      case 'accepted': return { icon: <ActivityIcon className="text-primary" />, text: "Consultation Active", color: "text-primary", border: "border-primary/10", bg: "bg-primary/5", desc: "The provider has accepted your request. You are now in an active clinical session." };
      case 'completed': return { icon: <CheckIcon className="text-emerald-500" />, text: "Session Completed", color: "text-emerald-600", border: "border-emerald-100", bg: "bg-emerald-50", desc: "The clinical session has been successfully closed and archived." };
      case 'rejected': return { icon: <XIcon className="text-rose-500" />, text: "Request Denied", color: "text-rose-600", border: "border-rose-100", bg: "bg-rose-50", desc: "The provider has declined the consultation request. Please contact support if this is an error." };
      default: return { icon: <ClockIcon className="text-slate-400" />, text: "Status Unknown", color: "text-slate-500", border: "border-slate-100", bg: "bg-slate-50", desc: "Searching for consultation status..." };
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
        <div className="h-12 w-12 border-4 border-primary border-t-transparent animate-spin rounded-full" />
        <p className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Loading consultation status...</p>
      </div>
    );
  }

  const display = record ? getStatusDisplay(record.status) : null;

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-10 border-b border-slate-100">
        <div>
          <Link href="/dashboard" className="inline-flex items-center gap-2 text-slate-400 font-bold text-xs uppercase tracking-widest mb-4 hover:text-primary transition-colors">
            <BackIcon size={14} />
            Dashboard
          </Link>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">Consultation Status</h1>
          <p className="text-slate-500 font-medium mt-2">Real-time monitoring of your virtual clinical connection.</p>
        </div>
        <div className="flex gap-3">
           <Badge variant="info">ID: {record?.id.slice(0, 8).toUpperCase() || 'N/A'}</Badge>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-12">
        {record ? (
          <div className="space-y-12">
            <div className={`p-16 rounded-3xl border-2 border-dashed ${display?.border} ${display?.bg} flex flex-col items-center text-center transition-all`}>
              <div className="h-24 w-24 rounded-3xl bg-white shadow-xl flex items-center justify-center mb-10 transition-transform hover:scale-105 duration-500">
                <div className="scale-[2.5]">{display?.icon}</div>
              </div>
              <h2 className={`text-3xl font-extrabold tracking-tight ${display?.color} mb-4`}>{display?.text}</h2>
              <p className="text-slate-500 font-medium max-w-sm mx-auto leading-relaxed">
                {display?.desc}
              </p>
              
              {record.status === 'accepted' && (
                <div className="mt-12 p-1.5 bg-white border border-slate-200 rounded-2xl shadow-sm inline-flex items-center gap-4 pl-6 pr-2">
                   <span className="text-sm font-bold text-slate-900">Provider is ready for you</span>
                   <button className="btn-primary !py-2 !text-xs !px-6">
                      Enter Session
                      <NextIcon size={14} />
                   </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <Card title="Request Metadata" icon={Info}>
                <div className="space-y-6 mt-4">
                  <div className="flex justify-between items-center py-3 border-b border-slate-50">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Target Provider</span>
                    <span className="text-sm font-extrabold text-slate-900">{(record as any).doctors?.name || record.doctor_id}</span>
                  </div>
                  <div className="flex justify-between items-center py-3 border-b border-slate-50">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Protocol Type</span>
                    <Badge variant={record.consent.mode === 'full' ? 'success' : 'info'}>{record.consent.mode === 'full' ? 'FULL_STREAM' : 'MASKED_STREAM'}</Badge>
                  </div>
                  <div className="flex justify-between items-center py-3">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Init Timestamp</span>
                    <span className="text-xs font-extrabold text-slate-500">{new Date(record.created_at).toLocaleString()}</span>
                  </div>
                </div>
              </Card>

              <Card title="Security Profile" icon={ShieldIcon}>
                <div className="space-y-6 mt-4">
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-100 flex gap-4">
                     <ShieldIcon size={20} className="text-emerald-600 shrink-0" />
                     <div>
                        <p className="text-xs font-bold text-emerald-800">Consent Bound</p>
                        <p className="text-[10px] font-medium text-emerald-700/70 mt-1 leading-relaxed">The shared record is filtered by the consent stored on this consultation request.</p>
                     </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex gap-4">
                     <Info size={20} className="text-blue-600 shrink-0" />
                     <div>
                        <p className="text-xs font-bold text-blue-800">Database Logging</p>
                        <p className="text-[10px] font-medium text-blue-700/70 mt-1 leading-relaxed">Provider access and completed session activity are written to the audit tables.</p>
                     </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>
        ) : (
          <div className="py-32 text-center premium-card !bg-slate-50/50 flex flex-col items-center">
            <div className="h-20 w-20 rounded-3xl bg-white border border-slate-100 shadow-sm flex items-center justify-center text-slate-300 mb-8">
              <ActivityIcon size={40} />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">No Active Consultation</h3>
            <p className="mt-2 text-slate-500 font-medium max-w-xs mx-auto italic">No consultation request is currently stored for this patient.</p>
            <Link href="/consultation/start" className="mt-10 btn-primary px-10 shadow-lg shadow-primary/10">
               Start Consultation
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
