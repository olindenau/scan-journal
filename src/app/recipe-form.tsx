import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Recipe } from "../data/recipes";
import { loadLibrary, upsertRecipe } from "../lib/userRecipes";
import { clearOcrDraft, loadOcrDraft } from "../lib/ocr";

type DraftIngredient = { name: string; keywords: string; grams: string };

const emptyDraft: DraftIngredient = { name: "", keywords: "", grams: "" };

export default function RecipeFormScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string; ocr?: string }>();
  const [emoji, setEmoji] = useState("🍲");
  const [title, setTitle] = useState("");
  const [timeMin, setTimeMin] = useState("30");
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([{ ...emptyDraft }]);
  const [stepsText, setStepsText] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    if (!params.id) return;
    // Aus der gesamten Bibliothek laden — auch mitgelieferte Rezepte sind
    // so bearbeitbar; das Speichern legt eine eigene Version mit gleicher id an.
    loadLibrary().then((all) => {
      const r = all.find((x) => x.id === params.id);
      if (!r) return;
      setEditingId(r.id);
      setEmoji(r.emoji);
      setTitle(r.title);
      setImageUrl(r.imageUrl ?? null);
      setTimeMin(String(r.timeMin));
      setIngredients(
        r.ingredients.map((g) => ({
          name: g.name,
          keywords: g.keywords.join(", "),
          grams: String(g.gramsPerPerson),
        }))
      );
      setStepsText(r.steps.join("\n"));
    });
  }, [params.id]);

  // OCR-Entwurf aus "Rezept scannen" übernehmen (neues Rezept)
  useEffect(() => {
    if (!params.ocr) return;
    loadOcrDraft().then((d) => {
      if (!d) return;
      setTitle(d.title);
      setIngredients(d.ingredients);
      setStepsText(d.stepsText);
      clearOcrDraft();
    });
  }, [params.ocr]);

  const updateIngredient = (i: number, patch: Partial<DraftIngredient>) =>
    setIngredients((prev) => prev.map((g, j) => (j === i ? { ...g, ...patch } : g)));

  // Foto aufnehmen oder aus der Galerie wählen und dauerhaft ins
  // App-Verzeichnis kopieren (Galerie-URIs können sich ändern/verfallen).
  const pickImage = async (useCamera: boolean) => {
    const perm = useCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Zugriff fehlt",
        useCamera
          ? "Für Fotos braucht die App Kamera-Zugriff (Einstellungen → Apps → Scan-Journal → Berechtigungen)."
          : "Für die Galerie braucht die App Zugriff auf deine Fotos (Einstellungen → Apps → Scan-Journal → Berechtigungen)."
      );
      return;
    }
    const result = useCamera
      ? await ImagePicker.launchCameraAsync({
          mediaTypes: ["images"],
          quality: 0.5,
          allowsEditing: true,
          aspect: [1, 1],
        })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.5,
          allowsEditing: true,
          aspect: [1, 1],
        });
    if (result.canceled || result.assets.length === 0) return;
    const uri = result.assets[0].uri;
    try {
      // Dateiname pro Rezept + Zeitstempel: eindeutiger URI, damit das
      // neue Bild sofort angezeigt wird (React Native cacht Datei-URIs
      // mit gleichem Pfad und würde sonst das alte Bild zeigen).
      const baseId = editingId ?? `user-${Date.now()}`;
      const docDir = FileSystem.documentDirectory ?? "";
      const dest = `${docDir}recipe-${baseId}-${Date.now()}.jpg`;
      const oldImage = imageUrl;
      if (oldImage !== null && oldImage.startsWith(docDir)) {
        try {
          await FileSystem.deleteAsync(oldImage, { idempotent: true });
        } catch {}
      }
      await FileSystem.copyAsync({ from: uri, to: dest });
      setImageUrl(dest);
    } catch {
      // Kopieren nicht möglich → Original-URI direkt verwenden
      setImageUrl(uri);
    }
  };

  const clearImage = () => setImageUrl(null);

  const save = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const recipe: Recipe = {
      id: editingId ?? `user-${Date.now()}`,
      emoji: emoji.trim() || "🍲",
      title: cleanTitle,
      timeMin: Math.max(1, parseInt(timeMin, 10) || 30),
      imageUrl: imageUrl ?? undefined,
      ingredients: ingredients
        .filter((g) => g.name.trim() && parseFloat(g.grams.replace(",", ".")) > 0)
        .map((g) => ({
          name: g.name.trim(),
          keywords: g.keywords
            .split(",")
            .map((k) => k.trim().toLowerCase())
            .filter(Boolean),
          gramsPerPerson: Math.round(parseFloat(g.grams.replace(",", "."))),
        })),
      steps: stepsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    };
    if (recipe.ingredients.length === 0) return;
    await upsertRecipe(recipe);
    router.back();
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Emoji + Name</Text>
        <View style={styles.row}>
          <TextInput
            style={[styles.input, styles.emojiInput]}
            value={emoji}
            onChangeText={setEmoji}
            maxLength={4}
          />
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={title}
            onChangeText={setTitle}
            placeholder="z. B. Omas Kartoffelsuppe"
            placeholderTextColor="#9a8b72"
          />
        </View>

        <Text style={styles.label}>Bild (optional)</Text>
        <View style={styles.imgRow}>
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.imgPreview} />
          ) : (
            <View style={[styles.imgPreview, styles.imgPreviewEmpty]}>
              <Text style={styles.imgPreviewEmoji}>{emoji.trim() || "🍲"}</Text>
            </View>
          )}
          <View style={styles.imgButtons}>
            <Pressable style={styles.imgBtn} onPress={() => pickImage(true)}>
              <Text style={styles.imgBtnText}>📷 Kamera</Text>
            </Pressable>
            <Pressable style={styles.imgBtn} onPress={() => pickImage(false)}>
              <Text style={styles.imgBtnText}>🖼 Galerie</Text>
            </Pressable>
            {imageUrl && (
              <Pressable style={styles.imgBtnClear} onPress={clearImage}>
                <Text style={styles.imgBtnClearText}>Bild entfernen</Text>
              </Pressable>
            )}
          </View>
        </View>

        <Text style={styles.label}>Dauer (Minuten)</Text>
        <TextInput
          style={styles.input}
          value={timeMin}
          onChangeText={setTimeMin}
          keyboardType="number-pad"
        />

        <Text style={styles.label}>Zutaten</Text>
        <Text style={styles.help}>
          Mengen gelten <Text style={styles.helpBold}>pro Person in Gramm</Text>.
          Der Zutatenname wird <Text style={styles.helpBold}>automatisch</Text>{" "}
          zum Auffinden gescannter Produkte benutzt („Mehl" findet
          „Weizenmehl Type 405"). Zusätzliche Schlüsselwörter brauchst du nur
          für Abkürzungen oder andere Namen — z. B. „möhre, carrot" bei der
          Zutat „Karotten".
        </Text>
        {ingredients.map((g, i) => (
          <View key={i} style={styles.ingCard}>
            <View style={styles.ingRow}>
              <TextInput
                style={[styles.input, { flex: 2 }]}
                value={g.name}
                onChangeText={(t) => updateIngredient(i, { name: t })}
                placeholder="Zutat, z. B. Mehl"
                placeholderTextColor="#9a8b72"
              />
              <TextInput
                style={[styles.input, styles.gramsInput]}
                value={g.grams}
                onChangeText={(t) => updateIngredient(i, { grams: t })}
                placeholder="g/Person"
                keyboardType="number-pad"
                placeholderTextColor="#9a8b72"
              />
              <Pressable
                style={styles.removeBtn}
                onPress={() =>
                  setIngredients((prev) => prev.filter((_, j) => j !== i))
                }
              >
                <Text style={styles.removeBtnText}>×</Text>
              </Pressable>
            </View>
            <TextInput
              style={[styles.input, styles.kwInput]}
              value={g.keywords}
              onChangeText={(t) => updateIngredient(i, { keywords: t })}
              placeholder="Weitere Schlüsselwörter (optional), z. B. möhre, carrot"
              placeholderTextColor="#9a8b72"
            />
          </View>
        ))}
        <Pressable
          style={styles.addBtn}
          onPress={() => setIngredients((prev) => [...prev, { ...emptyDraft }])}
        >
          <Text style={styles.addBtnText}>＋ Zutat</Text>
        </Pressable>

        <Text style={styles.label}>Zubereitung (ein Schritt pro Zeile)</Text>
        <TextInput
          style={[styles.input, styles.stepsInput]}
          value={stepsText}
          onChangeText={setStepsText}
          multiline
          placeholder={"Gemüse schneiden…\nAnbraten…"}
          placeholderTextColor="#9a8b72"
        />

        <Pressable
          style={[styles.saveBtn, !title.trim() && styles.saveBtnDisabled]}
          onPress={save}
        >
          <Text style={styles.saveBtnText}>
            {editingId ? "Änderungen speichern" : "Rezept speichern"}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 40 },
  label: { color: "#3d3327", fontWeight: "800", fontSize: 13, marginTop: 14, marginBottom: 6 },
  row: { flexDirection: "row", gap: 8 },
  input: { backgroundColor: "#fffdf8", color: "#3d3327", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  emojiInput: { width: 56, textAlign: "center", fontSize: 18 },
  imgRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  imgPreview: { width: 72, height: 72, borderRadius: 16, backgroundColor: "#f3e3cb" },
  imgPreviewEmpty: { alignItems: "center", justifyContent: "center" },
  imgPreviewEmoji: { fontSize: 32 },
  imgButtons: { gap: 8 },
  imgBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingVertical: 7, paddingHorizontal: 12, alignSelf: "flex-start" },
  imgBtnText: { color: "#2f7d4f", fontSize: 13, fontWeight: "800" },
  imgBtnClear: { alignSelf: "flex-start" },
  imgBtnClearText: { color: "#b3401e", fontSize: 12, fontWeight: "700" },
  gramsInput: { width: 90 },
  kwInput: { marginTop: 6, fontSize: 12, color: "#9a8b72", backgroundColor: "#f5f0e6" },
  help: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: -2, marginBottom: 10 },
  helpBold: { fontWeight: "800", color: "#6d5f4b" },
  ingCard: { backgroundColor: "#fffdf8", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", padding: 8, marginBottom: 8 },
  ingRow: { flexDirection: "row", gap: 8 },
  removeBtn: { width: 40, alignItems: "center", justifyContent: "center" },
  removeBtnText: { color: "#b3401e", fontSize: 22, fontWeight: "800" },
  addBtn: { backgroundColor: "#e3efe6", borderRadius: 20, paddingVertical: 10, alignItems: "center", marginTop: 8 },
  addBtnText: { color: "#2f7d4f", fontWeight: "800" },
  stepsInput: { minHeight: 100, textAlignVertical: "top" },
  saveBtn: { backgroundColor: "#2f7d4f", borderRadius: 22, paddingVertical: 14, alignItems: "center", marginTop: 20 },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
