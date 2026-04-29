"use client";

import React from "react";
import { 
  Calendar, 
  Clock, 
  Activity, 
  AlertCircle, 
  CheckCircle2, 
  TrendingUp, 
  TrendingDown,
  ArrowRight,
  ClipboardList,
  ShieldCheck,
  ChevronRight,
  MoreHorizontal,
  Brain
} from "lucide-react";
import type { RiskItem, TimelineItem } from "@/lib/types";

export function formatDate(value: string) {
  try {
    return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
  } catch {
    return value;
  }
}

export function Card({ title, children, action, icon: Icon, subtitle }: { title?: string; children: React.ReactNode; action?: React.ReactNode; icon?: any; subtitle?: string }) {
  return (
    <section className="premium-card">
      {(title || Icon) && (
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            {Icon && (
              <div className="h-10 w-10 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-600">
                <Icon size={20} />
              </div>
            )}
            <div>
              {title && <h3 className="text-base font-bold text-slate-900">{title}</h3>}
              {subtitle && <p className="text-xs text-slate-500 font-medium">{subtitle}</p>}
            </div>
          </div>
          {action}
        </div>
      )}
      <div>{children}</div>
    </section>
  );
}

export function Badge({ children, variant = "default" }: { children: React.ReactNode; variant?: "default" | "success" | "warning" | "danger" | "info" }) {
  const styles = {
    default: "bg-slate-100 text-slate-600 border-slate-200",
    success: "bg-emerald-50 text-emerald-700 border-emerald-100",
    warning: "bg-amber-50 text-amber-700 border-amber-100",
    danger: "bg-rose-50 text-rose-700 border-rose-100",
    info: "bg-blue-50 text-blue-700 border-blue-100"
  }[variant];

  return (
    <span className={`badge border ${styles}`}>
      {children}
    </span>
  );
}

export function StatCard({ 
  label, 
  value, 
  unit, 
  trend,
  trendValue,
  footer = "Last 24h",
  tone = "info" 
}: { 
  label: string; 
  value: string | number; 
  unit: string; 
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
  footer?: string;
  tone?: "success" | "warning" | "danger" | "info";
}) {
  const toneColors = {
    success: "text-emerald-600 bg-emerald-50",
    warning: "text-amber-600 bg-amber-50",
    danger: "text-rose-600 bg-rose-50",
    info: "text-blue-600 bg-blue-50"
  }[tone];

  return (
    <div className="premium-card group">
      <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-3">{label}</p>
      <div className="flex items-baseline gap-2 mb-4">
        <span className="text-3xl font-extrabold text-slate-900 tracking-tight">{value}</span>
        <span className="text-sm font-semibold text-slate-400">{unit}</span>
      </div>
      <div className="flex items-center justify-between">
        <div className={`flex items-center gap-1.5 px-2 py-1 rounded-lg text-[10px] font-bold ${toneColors}`}>
          {trend === "up" ? <TrendingUp size={12} /> : trend === "down" ? <TrendingDown size={12} /> : null}
          {trendValue}
        </div>
        <span className="text-[10px] font-medium text-slate-400">{footer}</span>
      </div>
    </div>
  );
}

export function Timeline({ items }: { items: TimelineItem[] }) {
  return (
    <div className="space-y-6 relative before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-[2px] before:bg-slate-100">
      {items.map((item, index) => (
        <div className="relative pl-12 group" key={index}>
          <div className="absolute left-0 top-1 h-10 w-10 rounded-full bg-white border-2 border-slate-100 flex items-center justify-center z-10 group-hover:border-primary transition-colors">
            <div className={`h-2.5 w-2.5 rounded-full ${
              item.kind === 'Consultation' ? 'bg-blue-500' : 
              item.kind === 'Diagnosis' ? 'bg-amber-500' : 
              'bg-emerald-500'
            }`} />
          </div>
          
          <div className="premium-card !p-5 hover:border-slate-300">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
              <div>
                <Badge variant={item.kind === 'Consultation' ? 'info' : item.kind === 'Diagnosis' ? 'warning' : 'success'}>
                  {item.kind}
                </Badge>
                <h4 className="text-sm font-bold text-slate-900 mt-2">{item.title}</h4>
              </div>
              <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5">
                <Calendar size={12} />
                {item.date}
              </span>
            </div>
            
            <p className="text-xs leading-relaxed text-slate-500 mb-4 font-medium">
              {item.detail}
            </p>
            
            <div className="flex items-center gap-4 pt-4 border-t border-slate-50">
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                <div className="h-5 w-5 rounded-full bg-slate-100 flex items-center justify-center text-slate-500 text-[8px]">
                  DR
                </div>
                {item.doctorName}
              </div>
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400">
                <Activity size={10} />
                {item.hospitalName}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function Toggle({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center justify-between w-full p-4 rounded-xl border-2 transition-all ${
        active 
          ? "border-primary bg-primary/5 ring-4 ring-primary/5" 
          : "border-slate-100 bg-white hover:border-slate-200"
      }`}
    >
      <span className={`text-sm font-bold ${active ? 'text-primary' : 'text-slate-600'}`}>{label}</span>
      <div className={`h-6 w-11 rounded-full transition-colors relative ${active ? 'bg-primary' : 'bg-slate-200'}`}>
        <div className={`absolute top-1 left-1 h-4 w-4 rounded-full bg-white transition-transform ${active ? 'translate-x-5' : ''}`} />
      </div>
    </button>
  );
}

export function SummaryCard({ summary, icon: Icon = Brain }: { summary: string; icon?: any }) {
  return (
    <div className="premium-card bg-slate-900 text-white border-none shadow-2xl relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-8 opacity-5 group-hover:scale-110 transition-transform duration-700">
        <Icon size={120} />
      </div>
      <div className="relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-8 w-8 bg-white/10 rounded-lg flex items-center justify-center">
            <Icon size={18} className="text-white" />
          </div>
          <h2 className="text-sm font-bold tracking-tight text-white/90">Clinical Intelligence Summary</h2>
        </div>
        <p className="text-sm leading-relaxed text-slate-100 font-medium italic">
          "{summary}"
        </p>
      </div>
    </div>
  );
}

export function formatTimestamp(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
