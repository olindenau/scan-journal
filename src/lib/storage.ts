import AsyncStorage from "@react-native-async-storage/async-storage";

export type Scan = {
  code: string;
  name?: string;
  brand?: string;
  quantity?: string;
  imageUrl?: string;
  categories?: string;
  source?: string;
  timestamp: number;
  /** Mindesthaltbarkeit als Unix-ms; bewusst als Datum statt Status-String. */
  expiresAt?: number;
  /** Wie oft dasselbe Produkt (gleicher Barcode) schon offen gescannt wurde — 1 = einmal */
  scansCount?: number;
  /** Zeitpunkt des letzten Scans bei zusammengefassten Einträgen */
  lastScannedAt?: number;
  /** ID der geplanten MHD-Erinnerung (expo-notifications) */
  reminderId?: string;
  /** Gesetztes Datum = "verbraucht". Bestand = alle Scans ohne dieses Feld. */
  consumedAt?: number;
};

const KEY = "scan-journal:scans";
const MAX_SCANS = 2000;

export async function loadScans(): Promise<Scan[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function appendScan(scan: Scan): Promise<void> {
  const scans = await loadScans();
  const next = [scan, ...scans].slice(0, MAX_SCANS);
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

/**
 * Speichert einen Scan und fasst Duplikate desselben Produkts
 * (gleicher Barcode, noch offen) zu einem Eintrag mit Zähler
 * zusammen, statt Zeilen zu stapeln. Manuelle Einträge ("manuell")
 * werden immer neu angelegt. Gibt den gespeicherten Eintrag zurück
 * (bei Zusammenführung mit dem bestehenden, unveränderten Zeitstempel).
 */
export async function upsertScan(scan: Scan): Promise<Scan> {
  const scans = await loadScans();
  if (scan.code !== "manuell") {
    const idx = scans.findIndex(
      (s) => !s.consumedAt && s.code === scan.code
    );
    if (idx >= 0) {
      const existing = scans[idx];
      const merged: Scan = {
        ...existing,
        name: scan.name ?? existing.name,
        brand: scan.brand ?? existing.brand,
        quantity: scan.quantity ?? existing.quantity,
        imageUrl: scan.imageUrl ?? existing.imageUrl,
        categories: scan.categories ?? existing.categories,
        source: scan.source ?? existing.source,
        expiresAt:
          existing.expiresAt !== undefined
            ? existing.expiresAt
            : scan.expiresAt,
        scansCount: (existing.scansCount ?? 1) + 1,
        lastScannedAt: scan.timestamp,
      };
      scans[idx] = merged;
      await persistScans(scans);
      return merged;
    }
  }
  const stored: Scan = { ...scan, scansCount: scan.scansCount ?? 1 };
  await persistScans([stored, ...scans].slice(0, MAX_SCANS));
  return stored;
}

/** Gesamte Liste zurückschreiben (z. B. nach nachträglicher Produkten-Anreicherung). */
export async function persistScans(scans: Scan[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(scans.slice(0, MAX_SCANS)));
}

/** Einen einzelnen Scan nachträglich ändern (Name, MHD, verbraucht …). */
export async function updateScan(
  timestamp: number,
  patch: Partial<Scan>
): Promise<void> {
  const scans = await loadScans();
  const next = scans.map((s) =>
    s.timestamp === timestamp ? { ...s, ...patch } : s
  );
  await persistScans(next);
}

/** Einen einzelnen Scan entfernen. */
export async function removeScan(timestamp: number): Promise<void> {
  const scans = await loadScans();
  const target = scans.find((s) => s.timestamp === timestamp);
  if (target?.reminderId) {
    // Geplante MHD-Erinnerung mit entfernen (dynamischer Import vermeidet
    // einen statischen Zirkel zwischen storage und reminders)
    try {
      const { cancelReminder } = await import("./reminders");
      await cancelReminder(target.reminderId);
    } catch {}
  }
  await persistScans(scans.filter((s) => s.timestamp !== timestamp));
}

export async function clearScans(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
