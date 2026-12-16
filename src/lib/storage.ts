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
  await persistScans(scans.filter((s) => s.timestamp !== timestamp));
}

export async function clearScans(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
