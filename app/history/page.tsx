"use client";

import { useEffect, useState } from "react";
import { Timeline } from "@/components/ui";
import type { HistoryRecord, TimelineItem } from "@/lib/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { History as HistoryIcon, Search, Filter } from "lucide-react";
import Link from "next/link";

export default function HistoryPage() {
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    if (!session) {
      setLoading(false);
      return;
    }
    const user = JSON.parse(session);
    const patientId = user.patientId;

    async function loadHistory() {
      if (!patientId || !isSupabaseConfigured || !supabase) {
        setLoading(false);
        return;
      }

      if (isSupabaseConfigured && supabase) {
        const { data } = await supabase
          .from("history")
          .select("*")
          .eq("patient_id", patientId)
          .order("created_at", { ascending: false });
        if (data) setHistory(data);
      }
      setLoading(false);
    }
    loadHistory();

    if (!patientId || !isSupabaseConfigured || !supabase) return;
    const realtimeClient = supabase;

    const channel = realtimeClient
      .channel(`history-${patientId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "history", filter: `patient_id=eq.${patientId}` }, loadHistory)
      .subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, []);

  const timelineItems: TimelineItem[] = history.map((record) => ({
    date: new Date(record.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
    kind: "Consultation",
    title: `Clinical Review: ${record.doctor_name}`,
    detail: record.summary,
    doctorName: record.doctor_name,
    hospitalName: record.hospital_name
  }));

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
        <div className="h-12 w-12 border-4 border-primary border-t-transparent animate-spin rounded-full" />
        <p className="text-sm font-bold text-slate-400 uppercase tracking-[0.2em]">Retrieving Archives...</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-10 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-widest mb-3">
             <HistoryIcon size={14} />
             System Archive
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight text-slate-900">Medical History</h1>
          <p className="text-slate-500 font-medium mt-2">Comprehensive longitudinal record of all clinical interactions.</p>
        </div>
        <div className="flex gap-3">
           <div className="relative group flex-1 md:w-64">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-primary transition-all" size={18} />
            <input 
              placeholder="Filter by diagnosis..."
              className="w-full bg-white border border-slate-200 py-3 pl-12 pr-6 rounded-xl text-sm font-semibold outline-none focus:ring-4 focus:ring-primary/5 focus:border-primary/40 transition-all shadow-sm"
            />
          </div>
          <button className="btn-secondary !px-4">
            <Filter size={18} />
          </button>
        </div>
      </div>

      <div className="space-y-10">
        {timelineItems.length > 0 ? (
          <Timeline items={timelineItems} />
        ) : (
          <div className="py-32 text-center premium-card !bg-slate-50/50 flex flex-col items-center">
            <div className="h-20 w-20 rounded-3xl bg-white border border-slate-100 shadow-sm flex items-center justify-center text-slate-300 mb-8">
              <HistoryIcon size={40} />
            </div>
            <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">No Archive Nodes Found</h3>
            <p className="mt-2 text-slate-500 font-medium max-w-xs mx-auto italic">Your medical timeline is currently empty. Data will appear here after your first consultation.</p>
            <Link href="/consultation/start" className="mt-10 btn-primary px-10 shadow-lg shadow-primary/10">
               Start First Consult
            </Link>
          </div>
        )}
      </div>

      <div className="pt-20 text-center">
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.4em]">End of Medical History</p>
      </div>
    </div>
  );
}
