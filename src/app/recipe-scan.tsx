import { useRouter } from "expo-router";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { requestAndPickImage } from "../lib/images";
import {
  OcrDraft,
  parseRecipeText,
  recognizeRecipeImage,
  saveOcrDraft,
} from "../lib/ocr";

/** Rezept per Foto scannen: Kamera/Galerie → Texterkennung (ML Kit) →
 * erkannte Zutaten als Entwurf → Übernahme ins Rezept-Formular,
 * wo alles bestätigt/korrigiert werden kann. */
export default function RecipeScanScreen() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<OcrDraft | null>(null);
  const [rawText, setRawText] = useState("");

  const scanImage = async (useCamera: boolean) => {
    const uri = await requestAndPickImage(useCamera);
    if (!uri) return;
    setBusy(true);
    setDraft(null);
    setRawText("");
    try {
      const text = await recognizeRecipeImage(uri);
      if (!text.trim()) {
        Alert.alert(
          "Kein Text gefunden",
          "Auf dem Foto war kein lesbarer Text. Versuch es mit einem schärferen, geradlinigen Foto."
        );
        return;
      }
      setRawText(text);
      setDraft(parseRecipeText(text));
    } catch (e) {
      Alert.alert(
        "Texterkennung fehlgeschlagen",
        e instanceof Error ? e.message : "Bitte noch einmal versuchen."
      );
    } finally {
      setBusy(false);
    }
  };

  const adoptDraft = async () => {
    if (!draft) return;
    await saveOcrDraft(draft);
    router.push({ pathname: "/recipe-form", params: { ocr: "1" } });
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Fotografiere ein Rezept (Kochbuch, Karte, Screenshot). Die App
          erkennt den Text und schlägt Zutaten vor — du prüfst alles im
          Rezept-Formular, bevor gespeichert wird.
        </Text>

        <View style={styles.buttonRow}>
          <Pressable
            style={styles.pickBtn}
            onPress={() => scanImage(true)}
            disabled={busy}
          >
            <Text style={styles.pickBtnText}>📷 Kamera</Text>
          </Pressable>
          <Pressable
            style={styles.pickBtn}
            onPress={() => scanImage(false)}
            disabled={busy}
          >
            <Text style={styles.pickBtnText}>🖼 Galerie</Text>
          </Pressable>
        </View>

        {busy && (
          <View style={styles.busyRow}>
            <ActivityIndicator color="#2f7d4f" />
            <Text style={styles.busyText}>Text wird erkannt …</Text>
          </View>
        )}

        {draft && (
          <>
            <Text style={styles.sectionTitle}>Erkannte Zutaten</Text>
            <View style={styles.card}>
              {draft.ingredients.length === 0 ? (
                <Text style={styles.help}>
                  Keine Zutatenzeilen erkannt — du kannst sie im Formular
                  manuell ergänzen.
                </Text>
              ) : (
                draft.ingredients.map((g, i) => (
                  <Text key={i} style={styles.ingredientLine}>
                    • {g.name}
                    {g.grams ? ` · ${g.grams} g` : " · Menge fehlt"}
                  </Text>
                ))
              )}
            </View>
            <Text style={styles.sectionTitle}>Vorschau Titel</Text>
            <View style={styles.card}>
              <Text style={styles.titleText}>{draft.title}</Text>
            </View>
            {rawText.length > 0 && (
              <>
                <Text style={styles.sectionTitle}>Erkannter Rohtext</Text>
                <View style={styles.card}>
                  <Text style={styles.rawText} selectable>
                    {rawText}
                  </Text>
                </View>
              </>
            )}
            <Pressable style={styles.adoptBtn} onPress={adoptDraft}>
              <Text style={styles.adoptBtnText}>
                📋 Als Rezept übernehmen ({draft.ingredients.length} Zutaten)
              </Text>
            </Pressable>
            <Text style={styles.help}>
              Im Formular kannst du Titel, Mengen und Zubereitung
              korrigieren, bevor du speicherst.
            </Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 40 },
  intro: { color: "#9a8b72", fontSize: 13, lineHeight: 19, marginBottom: 16 },
  buttonRow: { flexDirection: "row", gap: 10 },
  pickBtn: {
    flex: 1,
    backgroundColor: "#2f7d4f",
    borderRadius: 20,
    paddingVertical: 14,
    alignItems: "center",
  },
  pickBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  busyRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 20 },
  busyText: { color: "#2f7d4f", fontWeight: "700" },
  sectionTitle: {
    color: "#3d3327",
    fontWeight: "800",
    fontSize: 15,
    marginTop: 20,
    marginBottom: 8,
  },
  card: {
    backgroundColor: "#fffdf8",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#ece2cf",
    padding: 12,
  },
  ingredientLine: { color: "#3d3327", fontSize: 14, lineHeight: 22 },
  titleText: { color: "#3d3327", fontSize: 16, fontWeight: "800" },
  rawText: { color: "#6d5f4b", fontSize: 12, lineHeight: 18 },
  adoptBtn: {
    backgroundColor: "#2f7d4f",
    borderRadius: 22,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 20,
  },
  adoptBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  help: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: 10 },
});
