import type { SupabaseClient } from "@supabase/supabase-js";

export type ProfileSettings = {
  sessionNotifications: boolean;
  followUpReminders: boolean;
  emergencyAccess: boolean;
  autoShareHistory: boolean;
};

export const defaultProfileSettings: ProfileSettings = {
  sessionNotifications: true,
  followUpReminders: true,
  emergencyAccess: false,
  autoShareHistory: true
};

function settingsKey(userId: string) {
  return `pml-profile-settings-${userId}`;
}

function readLocalSettings(userId?: string): ProfileSettings {
  if (!userId || typeof window === "undefined") return defaultProfileSettings;

  try {
    return {
      ...defaultProfileSettings,
      ...JSON.parse(window.localStorage.getItem(settingsKey(userId)) ?? "{}")
    };
  } catch {
    return defaultProfileSettings;
  }
}

function writeLocalSettings(userId: string | undefined, settings: ProfileSettings) {
  if (!userId || typeof window === "undefined") return;
  window.localStorage.setItem(settingsKey(userId), JSON.stringify(settings));
}

export async function getProfileSettings(supabase: SupabaseClient | null, userId?: string): Promise<ProfileSettings> {
  if (!supabase || !userId) return readLocalSettings(userId);

  const { data, error } = await supabase
    .from("profile_settings")
    .select("session_notifications, follow_up_reminders, emergency_access, auto_share_history")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) return readLocalSettings(userId);

  const settings = {
    sessionNotifications: data.session_notifications ?? true,
    followUpReminders: data.follow_up_reminders ?? true,
    emergencyAccess: data.emergency_access ?? false,
    autoShareHistory: data.auto_share_history ?? true
  };
  writeLocalSettings(userId, settings);
  return settings;
}

export async function saveProfileSettings(
  supabase: SupabaseClient | null,
  userId: string | undefined,
  settings: ProfileSettings
) {
  writeLocalSettings(userId, settings);
  if (!supabase || !userId) return { data: null, error: null, source: "local" };

  const result = await supabase.from("profile_settings").upsert({
    user_id: userId,
    session_notifications: settings.sessionNotifications,
    follow_up_reminders: settings.followUpReminders,
    emergency_access: settings.emergencyAccess,
    auto_share_history: settings.autoShareHistory,
    updated_at: new Date().toISOString()
  });
  return { ...result, source: result.error ? "local" : "supabase" };
}
