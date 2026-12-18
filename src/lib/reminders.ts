import { loadScans, updateScan } from "./storage";
import { loadSettings, saveSettings } from "./settings";

type NotificationsModule = typeof import("expo-notifications");

const DAY = 24 * 60 * 60 * 1000;
/** Wie viele Tage vor dem MHD erinnert die App. */
const LEAD_DAYS = 2;

let mod: NotificationsModule | null | undefined;

/** expo-notifications lazily laden — in Expo Go ist das native Modul
 * nicht verfügbar und der Import schlägt fehl (dann null). */
async function getModule(): Promise<NotificationsModule | null> {
  if (mod !== undefined) return mod;
  try {
    mod = await import("expo-notifications");
  } catch {
    mod = null;
  }
  return mod;
}

export async function areRemindersEnabled(): Promise<boolean> {
  return (await loadSettings()).remindersEnabled === true;
}

/** Aktiviert/deaktiviert Erinnerungen. Beim Aktivieren werden die
 * Benachrichtigungs-Rechte angefragt. Returns false, wenn nicht möglich
 * (z. B. in Expo Go). */
export async function setRemindersEnabled(on: boolean): Promise<boolean> {
  if (on) {
    const N = await getModule();
    if (!N) return false;
    try {
      const perm = await N.getPermissionsAsync();
      const granted =
        perm.granted || (await N.requestPermissionsAsync()).granted;
      if (!granted) return false;
    } catch {
      return false;
    }
  }
  const s = await loadSettings();
  await saveSettings({ ...s, remindersEnabled: on });
  return true;
}

export async function cancelReminder(id?: string): Promise<void> {
  if (!id) return;
  const N = await getModule();
  if (!N) return;
  try {
    await N.cancelScheduledNotificationAsync(id);
  } catch {}
}

/**
 * Plant (oder entfernt) die MHD-Erinnerung zu einem Produkt.
 * Liest den Scan frisch aus dem Speicher, entfernt zuerst eine alte
 * Erinnerung und plant 2 Tage vor dem MHD eine neue — nur wenn
 * Erinnerungen aktiviert sind und das Datum nicht in der Vergangenheit
 * liegt.
 */
export async function scheduleMhdReminder(timestamp: number): Promise<void> {
  const scans = await loadScans();
  const scan = scans.find((s) => s.timestamp === timestamp);
  if (!scan) return;
  await cancelReminder(scan.reminderId);
  const enabled = await areRemindersEnabled();
  if (!enabled || scan.expiresAt === undefined) {
    if (scan.reminderId) await updateScan(timestamp, { reminderId: undefined });
    return;
  }
  const N = await getModule();
  if (!N) return;
  const when = new Date(scan.expiresAt - LEAD_DAYS * DAY);
  if (when.getTime() <= Date.now()) return;
  try {
    const id = await N.scheduleNotificationAsync({
      content: {
        title: "MHD läuft bald ab ⏰",
        body: `${scan.name ?? "Ein Produkt"}: MHD am ${new Date(
          scan.expiresAt
        ).toLocaleDateString("de-DE")}`,
      },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when },
    });
    await updateScan(timestamp, { reminderId: id });
  } catch {}
}
