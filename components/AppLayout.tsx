"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  ChevronDown,
  History,
  LayoutDashboard,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  Stethoscope,
  User
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { defaultProfileSettings, getProfileSettings, type ProfileSettings } from "@/lib/profileSettings";

type SessionUser = {
  id: string;
  role: "doctor" | "patient";
  name: string;
  email?: string;
  patientId?: string;
  specialization?: string;
};

type AppNotification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  tone: "info" | "success" | "warning";
};

function formatNotificationTime(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settings, setSettings] = useState<ProfileSettings>(defaultProfileSettings);

  useEffect(() => {
    function syncUser() {
      const session = window.localStorage.getItem("pml-current-user");
      setUser(session ? JSON.parse(session) : null);
    }

    syncUser();
    window.addEventListener("pml-session-change", syncUser);
    return () => window.removeEventListener("pml-session-change", syncUser);
  }, [pathname]);

  useEffect(() => {
    async function loadSettings() {
      if (!user || !isSupabaseConfigured || !supabase) {
        setSettings(defaultProfileSettings);
        return;
      }

      setSettings(await getProfileSettings(supabase, user.id));
    }

    loadSettings();
    window.addEventListener("pml-settings-change", loadSettings);
    return () => window.removeEventListener("pml-settings-change", loadSettings);
  }, [user]);

  useEffect(() => {
    async function loadNotifications() {
      if (!user || !isSupabaseConfigured || !supabase) {
        setNotifications([]);
        return;
      }

      if (user.role === "patient" && user.patientId) {
        const [stored, consultations, historyRows] = await Promise.all([
          supabase
            .from("notifications")
            .select("*")
            .eq("patient_id", user.patientId)
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("consultations")
            .select("*")
            .eq("patient_id", user.patientId)
            .order("created_at", { ascending: false })
            .limit(8),
          supabase
            .from("history")
            .select("*")
            .eq("patient_id", user.patientId)
            .order("created_at", { ascending: false })
            .limit(8)
        ]);

        const storedNotifications: AppNotification[] = (stored.data ?? [])
          .filter((item: any) => {
            const message = item.message ?? "";
            const isFollowUp = /follow[-\s]?up/i.test(message);
            const isSession = /accepted|session|consultation/i.test(message);
            if (isFollowUp && !settings.followUpReminders) return false;
            if (isSession && !settings.sessionNotifications) return false;
            return true;
          })
          .map((item: any) => ({
            id: item.id,
            title: item.status === "unread" ? "New notification" : "Notification",
            message: item.message,
            createdAt: item.created_at,
            tone: item.status === "unread" ? "info" : "success"
          }));

        const consultationNotifications: AppNotification[] = settings.sessionNotifications
          ? (consultations.data ?? [])
              .filter((item: any) => item.status === "accepted" || item.status === "completed")
              .map((item: any) => ({
                id: `consultation-${item.id}-${item.status}`,
                title: item.status === "accepted" ? "Request accepted" : "Session ended",
                message:
                  item.status === "accepted"
                    ? "Your doctor accepted the request. The consultation session is active."
                    : "Your consultation session has ended and the review was saved.",
                createdAt: item.created_at,
                tone: item.status === "accepted" ? "success" : "info"
              }))
          : [];

        const followUpNotifications: AppNotification[] = settings.followUpReminders
          ? (historyRows.data ?? [])
              .filter((item: any) => /follow[-\s]?up/i.test(item.summary ?? ""))
              .map((item: any) => ({
                id: `follow-up-${item.id}`,
                title: "Follow-up noted",
                message: "A doctor review mentions a follow-up.",
                createdAt: item.created_at,
                tone: "warning"
              }))
          : [];

        setNotifications(
          [...storedNotifications, ...consultationNotifications, ...followUpNotifications]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 10)
        );
        return;
      }

      const { data } = await supabase
        .from("consultations")
        .select("*, patients(name)")
        .order("created_at", { ascending: false })
        .limit(10);

      setNotifications(
        settings.sessionNotifications
          ? (data ?? [])
              .filter((item: any) => item.status === "pending" || item.status === "accepted")
              .map((item: any) => ({
                id: `doctor-${item.id}-${item.status}`,
                title: item.status === "pending" ? "New consultation request" : "Active session",
                message:
                  item.status === "pending"
                    ? `${item.patients?.name ?? "A patient"} is waiting for review.`
                    : `${item.patients?.name ?? "A patient"} has an active consultation session.`,
                createdAt: item.created_at,
                tone: item.status === "pending" ? "warning" : "success"
              }))
          : []
      );
    }

    loadNotifications();

    if (!user || !isSupabaseConfigured || !supabase) return;
    const realtimeClient = supabase;

    const channel = realtimeClient.channel(`layout-notifications-${user.id}`);

    if (user.role === "patient" && user.patientId) {
      channel
        .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `patient_id=eq.${user.patientId}` }, loadNotifications)
        .on("postgres_changes", { event: "*", schema: "public", table: "consultations", filter: `patient_id=eq.${user.patientId}` }, loadNotifications)
        .on("postgres_changes", { event: "*", schema: "public", table: "history", filter: `patient_id=eq.${user.patientId}` }, loadNotifications);
    } else {
      channel.on("postgres_changes", { event: "*", schema: "public", table: "consultations" }, loadNotifications);
    }

    channel.subscribe();

    return () => {
      realtimeClient.removeChannel(channel);
    };
  }, [pathname, settings, user]);

  const logout = () => {
    window.localStorage.removeItem("pml-current-user");
    window.dispatchEvent(new Event("pml-session-change"));
    setProfileOpen(false);
    router.push("/");
  };

  const isAuthPage = pathname === "/";

  const menuItems = useMemo(() => {
    return user?.role === "doctor"
      ? [{ name: "Clinical Queue", icon: LayoutDashboard, href: "/doctor" }]
      : [
          { name: "Health Overview", icon: LayoutDashboard, href: "/dashboard" },
          { name: "Medical Archive", icon: History, href: "/history" },
          { name: "Start Consultation", icon: Stethoscope, href: "/consultation/start" }
        ];
  }, [user?.role]);

  if (isAuthPage) return <>{children}</>;

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <aside className="fixed z-20 hidden h-full w-72 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="p-8">
          <Link href={user?.role === "doctor" ? "/doctor" : "/dashboard"} className="group flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-lg shadow-primary/20 transition-transform group-hover:scale-105">
              <ShieldCheck size={24} />
            </div>
            <span className="text-xl font-extrabold tracking-tight text-slate-900">
              Memory<span className="text-primary">Layer</span>
            </span>
          </Link>
        </div>

        <nav className="flex-1 space-y-2 px-4 py-4">
          <p className="mb-4 px-4 text-[10px] font-bold uppercase tracking-widest text-slate-400">Core Interface</p>
          {menuItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all ${
                pathname === item.href ? "bg-primary/5 text-primary shadow-sm" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <item.icon size={20} className={pathname === item.href ? "text-primary" : "text-slate-400"} />
              {item.name}
            </Link>
          ))}
        </nav>

        <div className="border-t border-slate-100 bg-slate-50/50 p-6">
          {user && (
            <Link href="/profile" className="mb-6 flex items-center gap-4 rounded-xl border border-slate-200/60 bg-white p-2 shadow-sm transition-colors hover:border-primary/30 hover:bg-primary/5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-white bg-slate-100 font-bold text-slate-600">
                {user.name?.[0] || "U"}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{user.name}</p>
                <p className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">{user.role}</p>
              </div>
            </Link>
          )}
          <button onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-50 px-4 py-3 text-sm font-bold text-rose-600 transition-colors hover:bg-rose-100">
            <LogOut size={18} />
            Terminate Session
          </button>
        </div>
      </aside>

      <main className="flex min-h-screen flex-1 flex-col lg:pl-72">
        <header className="sticky top-0 z-10 flex h-20 items-center justify-between border-b border-slate-200 bg-white/80 px-10 backdrop-blur-md">
          <div className="flex max-w-xl flex-1 items-center gap-4">
            <div className="relative w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
              <input
                placeholder="Search medical records, logs, or providers..."
                className="w-full rounded-xl border-none bg-slate-100/50 py-2.5 pl-12 pr-4 text-sm font-medium transition-all placeholder:text-slate-400 focus:ring-2 focus:ring-primary/20"
              />
            </div>
          </div>

          <div className="relative ml-10 flex items-center gap-4">
            <div className="relative">
              <button
                onClick={() => {
                  setNotificationsOpen((current) => !current);
                  setProfileOpen(false);
                }}
                className="relative rounded-xl p-2 text-slate-400 transition-colors hover:bg-slate-50 hover:text-slate-900"
              >
                <Bell size={22} />
                {notifications.length > 0 && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full border-2 border-white bg-rose-500" />}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 top-12 w-96 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-200/70">
                  <div className="border-b border-slate-100 p-5">
                    <h3 className="text-sm font-extrabold text-slate-900">Notifications</h3>
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      Consultation, follow-up, and session updates.
                    </p>
                  </div>
                  <div className="max-h-96 overflow-y-auto p-3">
                    {notifications.length === 0 ? (
                      <div className="py-12 text-center">
                        <p className="text-sm font-bold text-slate-400">No notifications yet.</p>
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <div key={item.id} className="rounded-xl p-4 transition-colors hover:bg-slate-50">
                          <div className="flex items-start gap-3">
                            <div
                              className={`mt-1 h-2.5 w-2.5 rounded-full ${
                                item.tone === "success" ? "bg-emerald-500" : item.tone === "warning" ? "bg-amber-500" : "bg-blue-500"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-bold text-slate-900">{item.title}</p>
                              <p className="mt-1 text-xs font-medium leading-5 text-slate-500">{item.message}</p>
                              <p className="mt-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{formatNotificationTime(item.createdAt)}</p>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-8 w-px bg-slate-200" />

            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((current) => !current);
                  setNotificationsOpen(false);
                }}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors hover:bg-slate-50"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                  <User size={17} />
                </div>
                <div className="hidden text-left sm:block">
                  <p className="max-w-32 truncate text-xs font-bold text-slate-900">{user?.name ?? "Profile"}</p>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{user?.role ?? "user"}</p>
                </div>
                <ChevronDown size={16} className="text-slate-400" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl shadow-slate-200/70">
                  <div className="border-b border-slate-100 p-4">
                    <p className="truncate text-sm font-extrabold text-slate-900">{user?.name}</p>
                    <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">{user?.role}</p>
                  </div>
                  <div className="p-2">
                    <Link href="/profile#account" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50">
                      <User size={17} />
                      Profile Management
                    </Link>
                    <Link href="/profile#settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50">
                      <Settings size={17} />
                      Basic Settings
                    </Link>
                    <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-bold text-rose-600 hover:bg-rose-50">
                      <LogOut size={17} />
                      Log Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 p-10">{children}</div>
      </main>
    </div>
  );
}
