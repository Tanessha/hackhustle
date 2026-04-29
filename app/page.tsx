"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { User, Stethoscope, Mail, Lock, ChevronRight, ShieldCheck } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [role, setRole] = useState<"doctor" | "patient">("patient");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function login() {
    if (!email || !password) {
      setError("Please fill in all authentication fields.");
      return;
    }
    
    setError("");
    setLoading(true);

    if (isSupabaseConfigured && supabase) {
      const { data: authData, error: signInError } = await supabase.auth.signInWithPassword({ email, password });
      
      if (signInError || !authData.user) {
        setLoading(false);
        setError(signInError?.message ?? "Access denied. Please check your credentials.");
        return;
      }

      const table = role === 'patient' ? 'patients' : 'doctors';
      const { data: profile } = await supabase
        .from(table)
        .select("*")
        .eq("id", authData.user.id)
        .single();

      if (!profile) {
        setLoading(false);
        setError(`No ${role} profile found for this account.`);
        return;
      }

      window.localStorage.setItem(
        "pml-current-user",
        JSON.stringify({
          id: authData.user.id,
          role: role,
          name: profile?.name,
          email: authData.user.email,
          patientId: role === 'patient' ? profile?.id : undefined,
          specialization: role === 'doctor' ? profile?.specialization : undefined
        })
      );
    } else {
      window.localStorage.setItem("pml-current-user", JSON.stringify({
        id: "mock-id",
        role: role,
        name: role === "patient" ? "Maya Raman" : "Dr. Priya Shah",
        email,
        patientId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"
      }));
    }

    window.dispatchEvent(new Event("pml-session-change"));

    if (role === "doctor") {
      router.push("/doctor");
    } else {
      router.push("/dashboard");
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[480px]">
        <div className="flex flex-col items-center mb-10">
          <div className="h-14 w-14 bg-primary rounded-2xl flex items-center justify-center text-white shadow-xl shadow-primary/20 mb-6">
            <ShieldCheck size={32} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 mb-2">MemoryLayer</h1>
          <p className="text-slate-500 font-medium tracking-tight italic">Your health, intelligently organized.</p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 shadow-xl shadow-slate-200/50 p-10">
          <div className="flex p-1.5 bg-slate-100 rounded-2xl mb-10">
            <button 
              className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-xl transition-all ${
                role === "patient" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
              onClick={() => setRole("patient")}
            >
              <User size={18} />
              Patient
            </button>
            <button 
              className={`flex-1 flex items-center justify-center gap-2 py-3 text-sm font-bold rounded-xl transition-all ${
                role === "doctor" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-700"
              }`}
              onClick={() => setRole("doctor")}
            >
              <Stethoscope size={18} />
              Provider
            </button>
          </div>

          <div className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Identity Token</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3.5 pl-12 pr-6 text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary/40 transition-all"
                  placeholder="name@institution.com"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-500 uppercase tracking-widest ml-1">Access Key</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                <input 
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3.5 pl-12 pr-6 text-sm font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary/40 transition-all"
                  placeholder="••••••••••••"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            {error && (
              <div className="p-4 bg-rose-50 border border-rose-100 rounded-xl flex gap-3">
                <div className="text-rose-500 shrink-0"><Lock size={18} /></div>
                <p className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">{error}</p>
              </div>
            )}

            <button 
              className="w-full btn-primary !py-4 !text-sm mt-4 shadow-lg shadow-primary/10"
              disabled={loading}
              onClick={login}
            >
              {loading ? "Establishing Link..." : "Authenticate Protocol"}
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="mt-12 text-center text-[10px] font-bold text-slate-400 uppercase tracking-[0.3em]">
          End-to-End Clinical Encryption Active
        </div>
      </div>
    </main>
  );
}
