import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { loadScans, persistScans, Scan } from "./storage";
import { Recipe } from "../data/recipes";
import { upsertRecipe } from "./userRecipes";
import { loadSettings } from "./settings";

const BESTAND_KIND = "scan-journal-bestand-v1";
const REZEPTE_KIND = "scan-journal-rezepte-v1";
const REZEPT_EINZEL_KIND = "scan-journal-rezept-v1";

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

/** Text aus einer gewählten Datei lesen. Wir nutzen durchgängig
 * React-Natives fetch: Er versteht file:// UND content:// (Android),
 * während expo-file-system bei beidem unter Expo Go gerne ablehnt
 * ("isn't readable" / "has been rejected"). */
async function readUriText(uri: string): Promise<string> {
  const res = await fetch(uri);
  return res.text();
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
    // Bilder und Benachrichtigungs-IDs sind gerätespezifisch →
    // bewusst nicht exportieren
    scans: scans.map(({ imageUrl, reminderId, ...rest }) => rest),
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
    // Gerätespezifische Felder nicht mit importieren
    const { reminderId, ...clean } = s;
    existing.set(s.timestamp, clean);
    added += 1;
  }
  await persistScans([...existing.values()]);
  return { added, skipped };
}

function gültigesRezept(r: unknown): r is Recipe {
  const x = r as Recipe;
  return (
    !!x &&
    typeof x.id === "string" &&
    typeof x.title === "string" &&
    Array.isArray(x.ingredients)
  );
}

/** ---------- Rezepte ---------- */

export async function exportRezepte(library: Recipe[]): Promise<void> {
  const { name } = await loadSettings();
  const payload = {
    kind: REZEPTE_KIND,
    exportedBy: name ?? undefined,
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

/** Ein einzelnes Rezept über den System-Teilen-Dialog senden
 * (WhatsApp, Mail, Dateien …). Empfänger importiert die Datei
 * über "⋯ → Rezepte importieren". */
export async function shareRecipe(recipe: Recipe): Promise<void> {
  const { name } = await loadSettings();
  const { imageUrl, ...rest } = recipe;
  const payload = {
    kind: REZEPT_EINZEL_KIND,
    sharedBy: name ?? undefined,
    sharedAt: new Date().toISOString(),
    recipe: { ...rest, owner: name ?? undefined },
  };
  const safeTitle = recipe.title
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "rezept";
  await writeAndShare(
    payload,
    `scan-journal-rezept-${safeTitle}.json`,
    "Rezept teilen"
  );
}

export async function importRezepte(): Promise<{
  imported: number;
}> {
  const data = await readPickedJson<{
    kind?: string;
    recipes?: unknown[];
    recipe?: unknown;
  }>(await pickJsonFile());
  if (data?.kind === REZEPTE_KIND && Array.isArray(data.recipes)) {
    let imported = 0;
    for (const r of data.recipes) {
      if (!gültigesRezept(r)) continue;
      await upsertRecipe({ ...r, imageUrl: undefined });
      imported += 1;
    }
    return { imported };
  }
  if (data?.kind === REZEPT_EINZEL_KIND && gültigesRezept(data.recipe)) {
    await upsertRecipe({ ...data.recipe, imageUrl: undefined });
    return { imported: 1 };
  }
  throw new Error(
    "Diese Datei ist kein Scan-Journal-Rezept-Export (oder ein älteres Format)."
  );
}
