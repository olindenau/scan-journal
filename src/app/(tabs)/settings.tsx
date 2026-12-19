import Constants from "expo-constants";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppSettings, loadSettings, saveSettings } from "../../lib/settings";
import { setRemindersEnabled } from "../../lib/reminders";

const HILFE: { titel: string; punkte: string[] }[] = [
  {
    titel: "🔍 Scannen",
    punkte: [
      "Barcode ins Rechteck halten — das Produkt wird automatisch erkannt.",
      "Nach jedem Scan pausiert die Kamera (Schutz vor Doppelscans). Mit dem grünen „Scannen“-Button machst du weiter.",
      "Direkt danach: „📅 MHD wählen“ → Datum aussuchen → „Speichern“. „Später“ überspringt das Datum.",
    ],
  },
  {
    titel: "📦 Bestand",
    punkte: [
      "Produkt antippen = auswählen. Ausgewählte Zutaten unten mit „Rezepte finden“ in Rezepte umwandeln.",
      "✏️ bearbeitet ein Produkt (Name, Marke, Menge, MHD, Bild), das Produktbild selbst lässt per Klick ändern, „Verbraucht“ nimmt es aus dem Bestand.",
      "Langes Drücken löscht ein Produkt.",
      "Über „Alle anzeigen“ kommst du in die Vollbild-Liste: sortieren (⇅), suchen, mehrere löschen, über „⋯“ den ganzen Bestand exportieren, importieren oder löschen.",
    ],
  },
  {
    titel: "🍳 Rezepte",
    punkte: [
      "Rezepte passen sich an deinen Bestand an: gezeigt wird, welche Zutaten da sind und für wie viele Personen es reicht (Mengen in Gramm pro Person).",
      "Eigenes Rezept: „＋ Eigenes“, Zutaten mit Gramm pro Person eintragen — der Zutatenname findet deine Produkte automatisch.",
      "📤 Rezept teilen: als QR-Code (anderes Scan-Journal scannst du damit) oder als Datei über WhatsApp, Mail usw.",
      "Import fremder Rezepte: im Rezepte-„⋯“-Menü „Rezepte importieren“, dann die geteilte Datei wählen.",
    ],
  },
  {
    titel: "💾 Datensicherung",
    punkte: [
      "Bestand und Rezepte lassen sich jeweils als JSON-Datei exportieren und auf jedem Gerät wieder importieren.",
      "Bilder werden aus technischen Gründen nicht mit übertragen.",
      "Dein Name aus den Einstellungen wird beim Rezept-Teilen als Urheber mitgeschickt — der Empfänger sieht „von <dein Name>“.",
    ],
  },
  {
    titel: "📊 Statistik",
    punkte: [
      "Zählt Scans und Verbrauch der letzten 7 Tage und warnt, wenn Produkte bald ablaufen.",
    ],
  },
];

export default function SettingsScreen() {
  const [settings, setSettings] = useState<AppSettings>({});
  const [savedHint, setSavedHint] = useState(false);

  useFocusEffect(
    useCallback(() => {
      loadSettings().then(setSettings);
    }, []),
  );

  const name = settings.name ?? "";

  const persist = () => {
    const next: AppSettings = {
      ...settings,
      name: name.trim() || undefined,
    };
    saveSettings(next);
    setSettings(next);
    setSavedHint(Boolean(name.trim()));
  };

  const toggleReminders = async (on: boolean) => {
    const ok = await setRemindersEnabled(on);
    if (on && !ok) {
      Alert.alert(
        "Erinnerungen nicht verfügbar",
        "MHD-Erinnerungen funktionieren in der installierten App (Development Build). In Expo Go sind Benachrichtigungen nicht verfügbar."
      );
      setSettings((s) => ({ ...s, remindersEnabled: false }));
      return;
    }
    setSettings((s) => ({ ...s, remindersEnabled: ok ? on : false }));
  };

  const version = Constants.expoConfig?.version ?? "?";
  const versionCode = Constants.expoConfig?.android?.versionCode;

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle}>Deine Daten</Text>
        <View style={styles.card}>
          <Text style={styles.label}>Name (für geteilte Rezepte)</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={(t) => setSettings((s) => ({ ...s, name: t }))}
            onEndEditing={persist}
            placeholder="z. B. Olaf"
            placeholderTextColor="#9a8b72"
            returnKeyType="done"
          />
          <Text style={styles.help}>
            Der Name wird bei geteilten Rezepten mitgeschickt — wer sie
            importiert, sieht „von {name.trim() || "…"}“ statt „eigen“.
            {savedHint ? " Gespeichert ✓" : ""}
          </Text>
        </View>

        <Text style={styles.sectionTitle}>Erinnerungen</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>MHD-Erinnerungen</Text>
              <Text style={styles.help}>
                2 Tage vor Ablauf eines Produkts eine Benachrichtigung
                erhalten. Funktioniert in der installierten App, nicht in
                Expo Go.
              </Text>
            </View>
            <Switch
              value={settings.remindersEnabled === true}
              onValueChange={toggleReminders}
              trackColor={{ true: "#2f7d4f", false: "#d9c9a8" }}
              thumbColor="#fffdf8"
            />
          </View>
        </View>

        <Text style={styles.sectionTitle}>Über die App</Text>
        <View style={styles.card}>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>App</Text>
            <Text style={styles.metaValue}>Scan-Journal</Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Version</Text>
            <Text style={styles.metaValue}>
              {version}
              {versionCode ? ` (Code ${versionCode})` : ""}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Entwickler</Text>
            <Text style={styles.metaValue}>Olaf Lindenau</Text>
          </View>
          <Pressable
            style={styles.metaRow}
            onPress={() =>
              Linking.openURL("mailto:olaflindenau@gmx.de?subject=Scan-Journal")
            }
          >
            <Text style={styles.metaLabel}>Kontakt</Text>
            <Text style={styles.metaLink}>olaflindenau@gmx.de ✉️</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Bedienungsanleitung</Text>
        {HILFE.map((block) => (
          <View key={block.titel} style={styles.card}>
            <Text style={styles.helpTitle}>{block.titel}</Text>
            {block.punkte.map((p, i) => (
              <Text key={i} style={styles.helpBullet}>
                • {p}
              </Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 40 },
  sectionTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16, marginTop: 18, marginBottom: 8 },
  card: {
    backgroundColor: "#fffdf8",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#ece2cf",
    padding: 14,
    marginBottom: 10,
  },
  label: { color: "#3d3327", fontWeight: "800", fontSize: 13, marginBottom: 6 },
  input: {
    backgroundColor: "#faf5ec",
    color: "#3d3327",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#ece2cf",
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  help: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: 8 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", paddingVertical: 4 },
  metaLabel: { color: "#9a8b72", fontSize: 14 },
  metaValue: { color: "#3d3327", fontSize: 14, fontWeight: "700" },
  metaLink: { color: "#2f7d4f", fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
  helpTitle: { color: "#3d3327", fontWeight: "800", fontSize: 14, marginBottom: 6 },
  helpBullet: { color: "#6d5f4b", fontSize: 13, lineHeight: 19, marginBottom: 4 },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 12 },
});
