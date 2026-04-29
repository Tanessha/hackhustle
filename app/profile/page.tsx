"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, ClipboardCheck, KeyRound, LogOut, Mail, Save, Settings, ShieldAlert, ShieldCheck, User, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui";
import { isSupabaseConfigured, supabase } from "@/lib/supabaseClient";
import { defaultProfileSettings, getProfileSettings, saveProfileSettings, type ProfileSettings } from "@/lib/profileSettings";

type ActivePanel = "account" | "settings";

type SessionUser = {
  id: string;
  role: "doctor" | "patient";
  name: string;
  email?: string;
  patientId?: string;
  specialization?: string;
};

function SettingToggle({
  active,
  description,
  icon: Icon,
  label,
  onClick
}: {
  active: boolean;
  description: string;
  icon?: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50 p-4 text-left transition-colors hover:border-primary/20 hover:bg-primary/5"
    >
      <span className="min-w-0">
        <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          {Icon && <Icon size={16} />}
          {label}
        </span>
        <span className="mt-1 block text-xs font-medium leading-relaxed text-slate-500">{description}</span>
      </span>
      <span className={`h-6 w-11 shrink-0 rounded-full p-1 transition-colors ${active ? "bg-primary" : "bg-slate-300"}`}>
        <span className={`block h-4 w-4 rounded-full bg-white transition-transform ${active ? "translate-x-5" : ""}`} />
      </span>
    </button>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [activePanel, setActivePanel] = useState<ActivePanel>("account");
  const [settings, setSettings] = useState<ProfileSettings>(defaultProfileSettings);
  const [saving, setSaving] = useState(false);
  const [settingsStatus, setSettingsStatus] = useState("Settings ready.");
  const [password, setPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState("Profile ready.");

  useEffect(() => {
    function syncPanelFromHash() {
      setActivePanel(window.location.hash === "#settings" ? "settings" : "account");
    }

    syncPanelFromHash();
    window.addEventListener("hashchange", syncPanelFromHash);
    return () => window.removeEventListener("hashchange", syncPanelFromHash);
  }, []);

  useEffect(() => {
    const session = window.localStorage.getItem("pml-current-user");
    if (!session) {
      router.push("/");
      return;
    }
    const parsedUser = JSON.parse(session);
    setUser(parsedUser);
    setDisplayName(parsedUser.name ?? "");

    async function loadSettings() {
      if (!isSupabaseConfigured || !supabase) return;
      setSettings(await getProfileSettings(supabase, parsedUser.id));
    }

    loadSettings();
  }, [router]);

  async function updateSettings(nextSettings: ProfileSettings) {
    setSettings(nextSettings);
    if (!user) return;

    setSaving(true);
    const result = await saveProfileSettings(isSupabaseConfigured ? supabase : null, user.id, nextSettings);
    setSettingsStatus(
      result?.source === "supabase"
        ? "Settings saved to your Supabase account."
        : "Settings saved locally. Run the latest schema.sql for cross-device sync."
    );
    window.dispatchEvent(new Event("pml-settings-change"));
    setSaving(false);
  }

  function logout() {
    window.localStorage.removeItem("pml-current-user");
    window.dispatchEvent(new Event("pml-session-change"));
    router.push("/");
  }

  async function saveProfile() {
    if (!user || !displayName.trim()) {
      setProfileStatus("Enter a display name before saving.");
      return;
    }

    setSavingProfile(true);
    const nextUser = { ...user, name: displayName.trim() };
    let savedToSupabase = false;

    if (isSupabaseConfigured && supabase) {
      const table = user.role === "patient" ? "patients" : "doctors";
      const rowId = user.role === "patient" ? user.patientId : user.id;
      const { error } = await supabase.from(table).update({ name: nextUser.name }).eq("id", rowId);
      savedToSupabase = !error;
      if (error) setProfileStatus(`Saved locally. Supabase update failed: ${error.message}`);
    }

    window.localStorage.setItem("pml-current-user", JSON.stringify(nextUser));
    window.dispatchEvent(new Event("pml-session-change"));
    setUser(nextUser);
    if (savedToSupabase) setProfileStatus("Profile saved to your account.");
    if (!isSupabaseConfigured || !supabase) setProfileStatus("Profile saved locally.");
    setSavingProfile(false);
  }

  async function changePassword() {
    if (!password || !isSupabaseConfigured || !supabase) {
      setPasswordStatus("Supabase login is required to change password.");
      return;
    }

    const { error } = await supabase.auth.updateUser({ password });
    setPasswordStatus(error ? error.message : "Password updated.");
    if (!error) setPassword("");
  }

  if (!user) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  const activePanelTitle = activePanel === "settings" ? "Basic Settings" : "Profile Management";
  const activePanelSubtitle =
    activePanel === "settings" ? "Notifications and consultation defaults" : "Identity, account access, and security controls";
  const ActivePanelIcon = activePanel === "settings" ? Settings : User;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="rounded-[28px] border border-slate-200 bg-white p-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/20">
              <ActivePanelIcon size={30} />
            </div>
            <div>
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-primary">
                <ShieldCheck size={14} />
                {activePanelTitle}
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
                {activePanel === "settings" ? activePanelTitle : user.name}
              </h1>
              <p className="mt-1 text-xs font-bold uppercase tracking-widest text-slate-400">
                {activePanel === "settings" ? activePanelSubtitle : `${user.role} / ID: ${user.id.slice(0, 8).toUpperCase()}`}
              </p>
            </div>
          </div>
          <button onClick={logout} className="btn-secondary text-rose-600 hover:bg-rose-50">
            <LogOut size={18} />
            Log Out
          </button>
        </div>
      </header>

      <div>
        {activePanel === "account" ? (
        <section id="account" className="scroll-mt-28">
          <Card title="Profile Management" icon={User} subtitle="Identity, account access, and security controls">
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Display name</label>
                <div className="mt-3 flex flex-col gap-3 sm:flex-row">
                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                  />
                  <button onClick={saveProfile} disabled={savingProfile} className="btn-primary whitespace-nowrap !px-5">
                    <Save size={16} />
                    {savingProfile ? "Saving" : "Save"}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    <Mail size={13} />
                    Email
                  </p>
                  <p className="mt-2 break-all text-sm font-extrabold text-slate-900">{user.email ?? "Not available"}</p>
                </div>
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Role</p>
                  <p className="mt-2 text-sm font-extrabold capitalize text-slate-900">{user.role}</p>
                </div>
              </div>

              {user.specialization && (
                <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Specialization</p>
                  <p className="mt-2 text-sm font-extrabold text-slate-900">{user.specialization}</p>
                </div>
              )}

              <SettingToggle
                active={settings.emergencyAccess}
                description="Let authorized care teams view essential details during emergency workflows."
                icon={ShieldAlert}
                label="Emergency profile access"
                onClick={() => updateSettings({ ...settings, emergencyAccess: !settings.emergencyAccess })}
              />

              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <KeyRound size={16} />
                  Change password
                </div>
                <div className="flex flex-col gap-3 sm:flex-row">
                  <input
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    type="password"
                    placeholder="New password"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold outline-none focus:border-primary/40 focus:ring-4 focus:ring-primary/5"
                  />
                  <button onClick={changePassword} className="btn-primary whitespace-nowrap !px-5">
                    Update
                  </button>
                </div>
                {passwordStatus && <p className="mt-3 text-xs font-bold text-slate-500">{passwordStatus}</p>}
              </div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{profileStatus}</p>
            </div>
          </Card>
        </section>
        ) : (
        <section id="settings" className="scroll-mt-28">
          <Card title="Basic Settings" icon={Settings} subtitle="Notifications and consultation defaults">
            <div className="mt-4 space-y-4">
              <SettingToggle
                active={settings.sessionNotifications}
                description="Show accepted, started, and completed consultation updates."
                icon={Bell}
                label="Session notifications"
                onClick={() => updateSettings({ ...settings, sessionNotifications: !settings.sessionNotifications })}
              />

              <SettingToggle
                active={settings.followUpReminders}
                description="Show follow-up reminders in the notification panel."
                icon={Bell}
                label="Follow-up reminders"
                onClick={() => updateSettings({ ...settings, followUpReminders: !settings.followUpReminders })}
              />

              <SettingToggle
                active={settings.autoShareHistory}
                description="Preselect medical history sharing when you start a consultation."
                icon={ClipboardCheck}
                label="Default consultation history sharing"
                onClick={() => updateSettings({ ...settings, autoShareHistory: !settings.autoShareHistory })}
              />

              <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Current behavior</p>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs font-bold text-slate-900">{settings.sessionNotifications || settings.followUpReminders ? "Notifications on" : "Notifications muted"}</p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">Applies to the top-bar notification center.</p>
                  </div>
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-xs font-bold text-slate-900">{settings.autoShareHistory ? "History preselected" : "History private by default"}</p>
                    <p className="mt-1 text-[11px] font-medium text-slate-500">Applies when starting a new consultation.</p>
                  </div>
                </div>
              </div>

              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {saving ? "Saving settings..." : settingsStatus}
              </p>
            </div>
          </Card>
        </section>
        )}
      </div>
    </div>
  );
}
