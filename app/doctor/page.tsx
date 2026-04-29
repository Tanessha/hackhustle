"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Search,
  ShieldCheck,
  Stethoscope,
  User
} from "lucide-react";
import { Badge, Card, formatDate } from "@/components/ui";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import type { ConsultationRecord } from "@/lib/types";

type QueueRecord = ConsultationRecord & {
  patients: {
    name?: string;
    age?: number;
    gender?: string;
  } | null;
};

type QueueSortKey = "created_at" | "name" | "age" | "gender" | "status";
type SortDirection = "asc" | "desc";

const queueHeaders: { key: QueueSortKey; label: string }[] = [
  { key: "created_at", label: "Requested" },
  { key: "name", label: "Patient" },
  { key: "age", label: "Age" },
  { key: "gender", label: "Gender" },
  { key: "status", label: "Status" }
];

function getSortValue(record: QueueRecord, key: QueueSortKey) {
  if (key === "created_at") return new Date(record.created_at).getTime();
  if (key === "name") return record.patients?.name?.toLowerCase() ?? "";
  if (key === "age") return record.patients?.age ?? 0;
  if (key === "gender") return record.patients?.gender?.toLowerCase() ?? "";
  return record.status;
}

function sortQueue(records: QueueRecord[], key: QueueSortKey, direction: SortDirection) {
  return [...records].sort((a, b) => {
    const left = getSortValue(a, key);
    const right = getSortValue(b, key);
    const result = left > right ? 1 : left < right ? -1 : 0;
    return direction === "asc" ? result : -result;
  });
}

export default function DoctorDashboard() {
  const router = useRouter();
  const [consultations, setConsultations] = useState<QueueRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<QueueSortKey>("created_at");
  const [sortDirection, setSortDirection] = useState<SortDirection>("desc");

  async function loadData() {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase
        .from("consultations")
        .select("*, patients(name, age, gender)")
        .order("created_at", { ascending: false });
      if (data) setConsultations(data as QueueRecord[]);
    }
    setLoading(false);
  }

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    if (session) {
      const user = JSON.parse(session);
      if (user.role !== "doctor") {
        router.push("/dashboard");
        return;
      }
    }
    loadData();

    if (!isSupabaseConfigured || !supabase) return;
    const realtimeClient = supabase;

    const channel = realtimeClient
      .channel("doctor-consultation-queue")
      .on("postgres_changes", { event: "*", schema: "public", table: "consultations" }, loadData)
      .on("postgres_changes", { event: "*", schema: "public", table: "patients" }, loadData)
      .subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, [router]);

  const filteredConsultations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const filtered = normalizedQuery
      ? consultations.filter((consultation) =>
          [
            consultation.patients?.name ?? "",
            consultation.patients?.gender ?? "",
            consultation.status,
            consultation.id
          ].some((value) => value.toLowerCase().includes(normalizedQuery))
        )
      : consultations;

    return sortQueue(filtered, sortKey, sortDirection);
  }, [consultations, query, sortDirection, sortKey]);

  function toggleSort(key: QueueSortKey) {
    if (sortKey === key) {
      setSortDirection((current) => (current === "asc" ? "desc" : "asc"));
      return;
    }

    setSortKey(key);
    setSortDirection(key === "created_at" ? "desc" : "asc");
  }

  async function acceptConsultation(id: string) {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase
        .from("consultations")
        .update({ status: "accepted" })
        .eq("id", id)
        .select("patient_id")
        .single();

      if (!error) {
        if (data?.patient_id) {
          await supabase.from("notifications").insert({
            patient_id: data.patient_id,
            message: "Your doctor accepted the request. The consultation session is active.",
            status: "unread"
          });
        }
        loadData();
      }
    }
  }

  const pendingCount = consultations.filter((item) => item.status === "pending").length;
  const activeCount = consultations.filter((item) => item.status === "accepted").length;
  const completedCount = consultations.filter((item) => item.status === "completed").length;

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white">
        <div className="grid gap-0 lg:grid-cols-[1.4fr_1fr]">
          <div className="bg-white p-8 md:p-10">
            <div className="mb-4 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
              <Stethoscope size={15} />
              Clinical Operations
            </div>
            <h1 className="max-w-2xl text-4xl font-extrabold tracking-tight text-slate-900">Patient Queue</h1>
            <p className="mt-4 max-w-2xl text-sm font-medium leading-7 text-slate-500">
              Sort and review inbound consultation requests as they change in the database.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Badge variant="info">{pendingCount} New</Badge>
              <Badge variant="success">{activeCount} Active</Badge>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 border-t border-slate-100 bg-slate-50 p-6 lg:border-l lg:border-t-0">
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Pending</p>
              <p className="mt-3 text-3xl font-extrabold text-amber-600">{pendingCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Active</p>
              <p className="mt-3 text-3xl font-extrabold text-emerald-600">{activeCount}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Closed</p>
              <p className="mt-3 text-3xl font-extrabold text-slate-900">{completedCount}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-6 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
              <Clock size={14} />
              Live Queue
            </div>
            <h2 className="text-2xl font-extrabold text-slate-900">Clinical Requests</h2>
          </div>
          <div className="relative w-full md:w-96">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search patient, status, or request ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-12 pr-4 text-sm font-semibold outline-none transition-all focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-slate-50">
              <tr>
                {queueHeaders.map((header) => (
                  <th key={header.key} className="px-6 py-4 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                    <button className="flex items-center gap-2 hover:text-slate-900" onClick={() => toggleSort(header.key)}>
                      {header.label}
                      {sortKey === header.key && (sortDirection === "asc" ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
                    </button>
                  </th>
                ))}
                <th className="px-6 py-4 text-right text-[11px] font-bold uppercase tracking-widest text-slate-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-sm font-bold uppercase tracking-widest text-slate-400">
                    Loading queue...
                  </td>
                </tr>
              ) : filteredConsultations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-300">
                      <User size={28} />
                    </div>
                    <p className="mt-5 text-sm font-bold uppercase tracking-widest text-slate-400">Queue Buffer Idle</p>
                  </td>
                </tr>
              ) : (
                filteredConsultations.map((consultation) => (
                  <tr key={consultation.id} className="transition-colors hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-6 py-5 text-sm font-bold text-slate-900">{formatDate(consultation.created_at)}</td>
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-extrabold text-slate-500">
                          {consultation.patients?.name?.[0] ?? "P"}
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-slate-900">{consultation.patients?.name ?? "Unknown Patient"}</p>
                          <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">{consultation.id.slice(0, 8)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-5 text-sm font-semibold text-slate-600">{consultation.patients?.age ?? "--"}Y</td>
                    <td className="whitespace-nowrap px-6 py-5 text-sm font-semibold capitalize text-slate-600">{consultation.patients?.gender ?? "--"}</td>
                    <td className="whitespace-nowrap px-6 py-5">
                      <Badge variant={consultation.status === "pending" ? "warning" : consultation.status === "accepted" ? "success" : "default"}>
                        {consultation.status}
                      </Badge>
                    </td>
                    <td className="px-6 py-5">
                      <div className="flex justify-end gap-3">
                        {consultation.status === "pending" && (
                          <button onClick={() => acceptConsultation(consultation.id)} className="btn-primary !px-5 !py-2 !text-xs">
                            Accept
                          </button>
                        )}
                        <Link href={`/doctor/case?id=${consultation.id}`} className="btn-secondary !px-5 !py-2 !text-xs">
                          Review
                          <ArrowUpRight size={14} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Queue Activity" icon={AlertCircle} subtitle="Derived from live consultation rows">
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {consultations.slice(0, 2).map((item) => (
              <div key={item.id} className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-sm font-extrabold tracking-tight text-slate-900">{item.patients?.name ?? "Unknown Patient"}</p>
                  <Badge variant={item.status === "pending" ? "warning" : item.status === "accepted" ? "success" : "default"}>{item.status}</Badge>
                </div>
                <p className="text-[11px] font-medium leading-relaxed text-slate-500">Requested {formatDate(item.created_at)}</p>
              </div>
            ))}
            {consultations.length === 0 && (
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
                <p className="text-sm font-extrabold tracking-tight text-slate-900">No consultation activity</p>
                <p className="mt-2 text-[11px] font-medium leading-relaxed text-slate-500">New patient requests will appear here from the database.</p>
              </div>
            )}
          </div>
        </Card>

        <Card title="Trust Layer" icon={ShieldCheck} subtitle="Derived from current queue state">
          <div className="mt-4 grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Consent</p>
              <p className="mt-3 text-sm font-extrabold text-emerald-600">{consultations.length} request(s)</p>
            </div>
            <div className="rounded-2xl border border-slate-100 bg-slate-50 p-5">
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Archive</p>
              <p className="mt-3 text-sm font-extrabold text-emerald-600">{completedCount} completed</p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
