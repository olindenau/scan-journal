import AsyncStorage from "@react-native-async-storage/async-storage";

export type AppSettings = {
  /** Name des Nutzers — erscheint bei Exporten und als Urheber-Label. */
  name?: string;
  /** MHD-Erinnerungen (lokale Benachrichtigung 2 Tage vor Ablauf) */
  remindersEnabled?: boolean;
};

const KEY = "scan-journal:settings";

export async function loadSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as AppSettings) : {};
  } catch {
    return {};
  }
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(s));
}
