import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { loadScans, persistScans, Scan } from "./storage";
import { Recipe } from "../data/recipes";
import { upsertRecipe } from "./userRecipes";

const BESTAND_KIND = "scan-journal-bestand-v1";
const REZEPTE_KIND = "scan-journal-rezepte-v1";

const HINT_BILDER =
  "\n\nHinweis: Bilder werden nicht mit exportiert bzw. importiert — sie liegen gerätespezifisch im App-Verzeichnis.";

async function writeAndShare(obj: unknown, filename: string, title: string) {
  const dir = FileSystem.cacheDirectory ?? "";
  const file = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(file, JSON.stringify(obj, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error("Teilen wird auf diesem Gerät nicht unterstützt.");
  }
  await Sharing.shareAsync(file, {
    mimeType: "application/json",
    dialogTitle: title,
  });
}

function pickJsonFile() {
  return DocumentPicker.getDocumentAsync({
    type: "application/json",
    copyToCacheDirectory: true,
  });
}

/** Text aus einer gewählten Datei lesen. expo-file-systems
 * readAsStringAsync unterstützt keine content://-URIs (Android) — dafür
 * nutzt React Natives fetch, der beide Schemata versteht. */
async function readUriText(uri: string): Promise<string> {
  if (uri.startsWith("content://")) {
    const res = await fetch(uri);
    return res.text();
  }
  return FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
}

async function readPickedJson<T>(result: {
  canceled: boolean;
  assets?: { uri: string; name?: string }[] | null;
}): Promise<T> {
  if (result.canceled || !result.assets?.[0]) {
    throw new Error("abgebrochen");
  }
  const raw = await readUriText(result.assets[0].uri);
  return JSON.parse(raw) as T;
}

/** ---------- Bestand ---------- */

export async function exportBestand(scans: Scan[]): Promise<void> {
  const payload = {
    kind: BESTAND_KIND,
    exportedAt: new Date().toISOString(),
    // Bilder sind gerätespezifische Dateipfade → bewusst nicht exportieren
    scans: scans.map(({ imageUrl, ...rest }) => rest),
  };
  await writeAndShare(
    payload,
    `scan-journal-bestand-${new Date().toISOString().slice(0, 10)}.json`,
    "Bestand exportieren"
  );
}

export async function importBestand(): Promise<{
  added: number;
  skipped: number;
}> {
  const data = await readPickedJson<{
    kind?: string;
    scans?: Scan[];
  }>(await pickJsonFile());
  if (data?.kind !== BESTAND_KIND || !Array.isArray(data.scans)) {
    throw new Error(
      "Diese Datei ist kein Scan-Journal-Bestands-Export (oder ein älteres Format)."
    );
  }
  const gültig = data.scans.filter(
    (s) => s && typeof s.code === "string" && typeof s.timestamp === "number"
  );
  const existing = new Map<number, Scan>();
  for (const s of await loadScans()) existing.set(s.timestamp, s);
  let added = 0;
  let skipped = 0;
  for (const s of gültig) {
    if (existing.has(s.timestamp)) {
      skipped += 1;
      continue;
    }
    existing.set(s.timestamp, s);
    added += 1;
  }
  await persistScans([...existing.values()]);
  return { added, skipped };
}

/** ---------- Rezepte ---------- */

export async function exportRezepte(library: Recipe[]): Promise<void> {
  const payload = {
    kind: REZEPTE_KIND,
    exportedAt: new Date().toISOString(),
    // Bilder sind gerätespezifische Dateipfade → bewusst nicht exportieren
    recipes: library.map(({ imageUrl, ...rest }) => rest),
  };
  await writeAndShare(
    payload,
    `scan-journal-rezepte-${new Date().toISOString().slice(0, 10)}.json`,
    "Rezepte exportieren"
  );
}

export async function importRezepte(): Promise<{
  imported: number;
}> {
  const data = await readPickedJson<{
    kind?: string;
    recipes?: Recipe[];
  }>(await pickJsonFile());
  if (data?.kind !== REZEPTE_KIND || !Array.isArray(data.recipes)) {
    throw new Error(
      "Diese Datei ist kein Scan-Journal-Rezept-Export (oder ein älteres Format)."
    );
  }
  let imported = 0;
  for (const r of data.recipes) {
    if (
      !r ||
      typeof r.id !== "string" ||
      typeof r.title !== "string" ||
      !Array.isArray(r.ingredients)
    ) {
      continue;
    }
    await upsertRecipe({ ...r, imageUrl: undefined });
    imported += 1;
  }
  return { imported };
}
