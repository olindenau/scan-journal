import { Alert } from "react-native";
import { exportBestand, importBestand } from "./backup";
import { loadScans } from "./storage";

/** Bestand exportieren: JSON-Datei über den Teilen-Dialog abgeben. */
export async function doExportBestand(): Promise<void> {
  try {
    await exportBestand(await loadScans());
  } catch (e) {
    if (e instanceof Error && e.message === "abgebrochen") return;
    Alert.alert(
      "Fehler",
      "Der Export konnte nicht erstellt werden. Bitte noch einmal versuchen."
    );
  }
}

/** Bestand importieren: JSON-Datei wählen, vorhandene Produkte bleiben,
 * neue werden ergänzt. onChanged wird nach erfolgreichem Import gerufen. */
export function showImportBestand(onChanged?: () => void): void {
  Alert.alert(
    "Bestand importieren",
    "Produkte aus einer Export-Datei werden ergänzt — bereits vorhandene bleiben unverändert.\n\nHinweis: Bilder werden nicht mit importiert.",
    [
      { text: "Abbrechen", style: "cancel" },
      {
        text: "Datei wählen",
        onPress: async () => {
          try {
            const res = await importBestand();
            onChanged?.();
            Alert.alert(
              "Import abgeschlossen",
              `${res.added} Produkt${res.added === 1 ? "" : "e"} importiert, ${res.skipped} waren schon vorhanden.`
            );
          } catch (e) {
            if (e instanceof Error && e.message === "abgebrochen") return;
            Alert.alert(
              "Import nicht möglich",
              e instanceof Error && e.message
                ? e.message
                : "Die Datei konnte nicht gelesen werden."
            );
          }
        },
      },
    ]
  );
}

/** Das "⋯"-Menü für Bestand-Backup-Aktionen (Export/Import). */
export function showBestandBackupMenu(onChanged?: () => void): void {
  Alert.alert("Bestand", undefined, [
    { text: "📤 Bestand exportieren", onPress: () => doExportBestand() },
    { text: "📥 Bestand importieren", onPress: () => showImportBestand(onChanged) },
    { text: "Abbrechen", style: "cancel" as const },
  ]);
}
