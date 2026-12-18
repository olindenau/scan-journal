import AsyncStorage from "@react-native-async-storage/async-storage";

export type OcrIngredient = { name: string; keywords: string; grams: string };

export type OcrDraft = {
  title: string;
  ingredients: OcrIngredient[];
  stepsText: string;
};

const DRAFT_KEY = "scan-journal:ocr-draft";

/** Texterkennung per Google ML Kit — nur im Development Build verfügbar,
 * deshalb dynamischer Import mit sauberem Fehlerfall. */
export async function recognizeRecipeImage(uri: string): Promise<string> {
  try {
    const TextRecognition = (
      await import("@react-native-ml-kit/text-recognition")
    ).default;
    const result = await TextRecognition.recognize(uri);
    return result.text ?? "";
  } catch {
    throw new Error(
      "Texterkennung nicht verfügbar — bitte die installierte App (Development Build) verwenden."
    );
  }
}

/**
 * Wandelt erkannten Rezepttext in einen Formular-Entwurf um.
 * Heuristiken für deutsche Rezepte:
 * - "200 g Mehl", "500g Zucker", "1 kg Kartoffeln", "250 ml Milch"
 * - Aufzählungs-Zeilen ohne Menge ("•Zwiebeln") werden als Zutat ohne
 *   Gramm übernommen (du ergänzt die Menge im Formular)
 * - erste kurze Zeile = Titel, übrige Zeilen = Zubereitung
 */
export function parseRecipeText(text: string): OcrDraft {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Mengen mit Gramm-Umwandlung: g/gram/kg/ml/l
  const gramRe =
    /^(\d+(?:[.,]\d+)?)\s*(g|gram|kg|ml|l)\b\.?\s*[:\-]?\s*(.+)$/i;
  // Mengen mit anderen Einheiten (EL, TL, Prise, Stück …) — Zutat wird
  // erkannt, Gramm muss im Formular ergänzt werden
  const otherUnitRe =
    /^(\d+(?:[.,]\d+)?)\s*(el|tl|prise|stück|st|dose|bund)\b\.?\s*[:\-]?\s*(.+)$/i;
  // Umgekehrtes Format: "Mehl 200 g"
  const reverseRe =
    /^(.+?)\s*[:,\-]?\s*(\d+(?:[.,]\d+)?)\s*(g|gram|kg|ml|l)\b\.?$/i;
  const bulletRe = /^[-•*–]\s*(.+)$/;

  const toGrams = (amount: number, unit: string): number =>
    unit === "kg" || unit === "l" ? amount * 1000 : amount;

  const ingredients: OcrIngredient[] = [];
  const stepLines: string[] = [];
  let title = "";

  lines.forEach((line, i) => {
    const gramMatch = line.match(gramRe);
    if (gramMatch) {
      const amount = parseFloat(gramMatch[1].replace(",", "."));
      const name = gramMatch[3].trim();
      if (name) {
        ingredients.push({
          name,
          keywords: "",
          grams: String(Math.round(toGrams(amount, gramMatch[2].toLowerCase()))),
        });
        return;
      }
    }
    const reverseMatch = line.match(reverseRe);
    if (reverseMatch) {
      const name = reverseMatch[1].trim();
      const amount = parseFloat(reverseMatch[2].replace(",", "."));
      if (name) {
        ingredients.push({
          name,
          keywords: "",
          grams: String(
            Math.round(toGrams(amount, reverseMatch[3].toLowerCase()))
          ),
        });
        return;
      }
    }
    const otherMatch = line.match(otherUnitRe);
    if (otherMatch && otherMatch[3].trim()) {
      ingredients.push({
        name: otherMatch[3].trim(),
        keywords: "",
        grams: "",
      });
      return;
    }
    const bulletMatch = line.match(bulletRe);
    if (bulletMatch && bulletMatch[1].trim()) {
      ingredients.push({
        name: bulletMatch[1].trim(),
        keywords: "",
        grams: "",
      });
      return;
    }
    if (i === 0 && line.length <= 60 && !gramRe.test(line)) {
      title = line;
      return;
    }
    stepLines.push(line);
  });

  return {
    title: title || "Gescanntes Rezept",
    ingredients,
    stepsText: stepLines.join("\n"),
  };
}

export async function saveOcrDraft(draft: OcrDraft): Promise<void> {
  await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export async function loadOcrDraft(): Promise<OcrDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as OcrDraft) : null;
  } catch {
    return null;
  }
}

export async function clearOcrDraft(): Promise<void> {
  await AsyncStorage.removeItem(DRAFT_KEY);
}
