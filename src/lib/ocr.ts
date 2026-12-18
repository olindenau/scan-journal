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

  const gramRe =
    /^(\d+(?:[.,]\d+)?)\s*(g|gram|kg|ml|l)\b\.?\s*[:\-]?\s*(.+)$/i;
  const bulletRe = /^[-•*–]\s*(.+)$/;

  const ingredients: OcrIngredient[] = [];
  const stepLines: string[] = [];
  let title = "";

  lines.forEach((line, i) => {
    const gramMatch = line.match(gramRe);
    if (gramMatch) {
      const amount = parseFloat(gramMatch[1].replace(",", "."));
      const unit = gramMatch[2].toLowerCase();
      const grams =
        unit === "kg" || unit === "l" ? amount * 1000 : amount;
      const name = gramMatch[3].trim();
      if (name) {
        ingredients.push({ name, keywords: "", grams: String(Math.round(grams)) });
        return;
      }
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
