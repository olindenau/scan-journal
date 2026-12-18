import {
  useLocalSearchParams,
  useRouter,
  useFocusEffect,
} from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import * as FileSystem from "expo-file-system/legacy";
import { Recipe } from "../data/recipes";
import { checkIngredients } from "../lib/cook";
import { recipeToQrPayload } from "../lib/recipeShare";
import { shareRecipe } from "../lib/backup";
import {
  deleteUserRecipe,
  loadLibrary,
  loadUserRecipes,
  upsertRecipe,
} from "../lib/userRecipes";
import { loadScans, Scan } from "../lib/storage";
import { loadSettings } from "../lib/settings";

export default function RecipeDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [isUser, setIsUser] = useState(false);
  const [openScans, setOpenScans] = useState<Scan[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [myName, setMyName] = useState<string | undefined>(undefined);

  const load = useCallback(async () => {
    if (!params.id) return;
    const [lib, user, scans, settings] = await Promise.all([
      loadLibrary(),
      loadUserRecipes(),
      loadScans(),
      loadSettings(),
    ]);
    setRecipe(lib.find((r) => r.id === params.id) ?? null);
    setIsUser(user.some((u) => u.id === params.id));
    setOpenScans(scans.filter((s) => !s.consumedAt));
    setMyName(settings.name);
  }, [params.id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const availability = useMemo(() => {
    if (!recipe) return null;
    const { owned, missing } = checkIngredients(recipe, openScans);
    const matched = new Map(
      owned.map((o) => [o.ingredient.name, o.product])
    );
    return {
      ownedCount: owned.length,
      total: recipe.ingredients.length,
      matched,
    };
  }, [recipe, openScans]);

  // Teilen-Menü: QR-Code für Scan-Journal-Nutzer, Datei über den
  // System-Dialog (WhatsApp, Mail, …) für alle anderen Wege.
  const askShare = () => {
    if (!recipe) return;
    Alert.alert("Rezept teilen", recipe.title, [
      { text: "📱 QR-Code anzeigen", onPress: () => setShareOpen(true) },
      {
        text: "📤 Als Datei senden (WhatsApp, Mail …)",
        onPress: async () => {
          try {
            await shareRecipe(recipe);
          } catch (e) {
            if (e instanceof Error && e.message === "abgebrochen") return;
            Alert.alert(
              "Fehler",
              "Das Rezept konnte nicht geteilt werden. Bitte noch einmal versuchen."
            );
          }
        },
      },
      { text: "Abbrechen", style: "cancel" as const },
    ]);
  };

  const confirmDelete = () => {
    if (!recipe) return;
    Alert.alert(
      "Rezept löschen?",
      recipe.title,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            await deleteUserRecipe(recipe.id);
            router.back();
          },
        },
      ]
    );
  };

  // Bild direkt in der Rezeptansicht austauschen — ohne Umweg übers
  // Bearbeiten-Formular. Gespeichert wird sofort; die Ansicht bleibt offen.
  const swapImage = async (useCamera: boolean) => {
    if (!recipe) return;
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
      // Eindeutiger Dateiname (Rezept-ID + Zeitstempel), damit das neue
      // Bild sofort erscheint und nicht aus dem Image-Cache das alte kommt.
      const docDir = FileSystem.documentDirectory ?? "";
      const dest = `${docDir}recipe-${recipe.id}-${Date.now()}.jpg`;
      const oldImage = recipe.imageUrl;
      if (oldImage !== undefined && oldImage.startsWith(docDir)) {
        try {
          await FileSystem.deleteAsync(oldImage, { idempotent: true });
        } catch {}
      }
      await FileSystem.copyAsync({ from: uri, to: dest });
      await upsertRecipe({ ...recipe, imageUrl: dest });
      load();
    } catch {
      Alert.alert("Fehler", "Das Bild konnte nicht gespeichert werden.");
    }
  };

  const askImageSource = () => {
    if (!recipe) return;
    Alert.alert("Rezeptbild ändern", recipe.title, [
      { text: "📷 Kamera", onPress: () => swapImage(true) },
      { text: "🖼 Galerie", onPress: () => swapImage(false) },
      { text: "Abbrechen", style: "cancel" },
    ]);
  };

  if (!recipe) {
    return (
      <SafeAreaView style={styles.container}>
        <Text style={styles.empty}>Rezept nicht gefunden.</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Pressable onPress={askImageSource} style={styles.heroImageWrap}>
            {recipe.imageUrl ? (
              <Image source={{ uri: recipe.imageUrl }} style={styles.heroImage} />
            ) : (
              <View style={[styles.heroImage, styles.heroImageEmpty]}>
                <Text style={styles.heroEmoji}>{recipe.emoji}</Text>
              </View>
            )}
            <View style={styles.heroCameraBadge}>
              <Text style={styles.heroCameraBadgeText}>📷</Text>
            </View>
          </Pressable>
          <Text style={styles.title}>{recipe.title}</Text>
          <View style={styles.metaRow}>
            <View style={styles.chip}>
              <Text style={styles.chipText}>⏱ {recipe.timeMin} Min</Text>
            </View>
            <View style={styles.chip}>
              <Text style={styles.chipText}>
                🥣 {recipe.ingredients.length} Zutaten
              </Text>
            </View>
            <View style={[styles.chip, styles.chipUser]}>
              <Text style={[styles.chipText, styles.chipTextUser]}>
                🥣 {availability?.ownedCount ?? 0}/{availability?.total ?? 0} im
                Bestand
              </Text>
            </View>
            {(recipe.owner && recipe.owner !== myName) || isUser ? (
              <View style={[styles.chip, styles.chipUser]}>
                <Text style={[styles.chipText, styles.chipTextUser]}>
                  {recipe.owner && recipe.owner !== myName
                    ? `von ${recipe.owner}`
                    : myName
                      ? `von ${myName}`
                      : "eigen"}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        <Text style={styles.sectionTitle}>Zutaten (pro Person)</Text>
        <View style={styles.card}>
          {recipe.ingredients.map((g) => {
            const have = availability?.matched.has(g.name);
            return (
              <View key={g.name} style={styles.ingRow}>
                <Text
                  style={[styles.ingMark, have ? styles.ingMarkOk : styles.ingMarkNo]}
                >
                  {have ? "✓" : "✗"}
                </Text>
                <Text style={styles.ingName}>{g.name}</Text>
                <Text style={styles.ingGrams}>
                  {have ? "im Bestand" : "fehlt"} · {g.gramsPerPerson} g
                </Text>
              </View>
            );
          })}
        </View>

        {recipe.steps.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>Zubereitung</Text>
            <View style={styles.card}>
              {recipe.steps.map((s, i) => (
                <Text key={i} style={styles.step}>
                  <Text style={styles.stepNum}>{i + 1}. </Text>
                  {s}
                </Text>
              ))}
            </View>
          </>
        )}

        <View style={styles.buttonRow}>
          <Pressable style={styles.primaryBtn} onPress={askShare}>
            <Text style={styles.primaryBtnText}>📤 Rezept teilen</Text>
          </Pressable>
          <Pressable
            style={styles.secondaryBtn}
            onPress={() =>
              router.push({
                pathname: "/recipe-form",
                params: { id: recipe.id },
              })
            }
          >
            <Text style={styles.secondaryBtnText}>✎ Bearbeiten</Text>
          </Pressable>
        </View>
        <Pressable onPress={confirmDelete}>
          <Text style={styles.deleteText}>Rezept löschen</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={shareOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setShareOpen(false)}
      >
        <Pressable style={styles.qrBackdrop} onPress={() => setShareOpen(false)}>
          <Pressable style={styles.qrCard} onPress={() => {}}>
            <Text style={styles.qrTitle}>
              {recipe.emoji} {recipe.title}
            </Text>
            <View style={styles.qrBox}>
              <QRCode
                value={recipeToQrPayload(recipe)}
                size={230}
                backgroundColor="#fffdf8"
                color="#3d3327"
              />
            </View>
            <Text style={styles.qrNote}>
              Mit Scan-Journal scannen — das Rezept landet direkt in der
              Bibliothek.
            </Text>
            <Pressable style={styles.qrClose} onPress={() => setShareOpen(false)}>
              <Text style={styles.qrCloseText}>Fertig</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 40 },
  empty: { color: "#9a8b72", textAlign: "center", marginTop: 32 },
  hero: { alignItems: "center", marginTop: 8 },
  emoji: { fontSize: 52 },
  heroImageWrap: { position: "relative" },
  heroImage: { width: 96, height: 96, borderRadius: 24, backgroundColor: "#f3e3cb" },
  heroImageEmpty: { alignItems: "center", justifyContent: "center" },
  heroEmoji: { fontSize: 44 },
  heroCameraBadge: {
    position: "absolute",
    right: -6,
    bottom: -6,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#fffdf8",
    borderWidth: 1,
    borderColor: "#d5e6d9",
    alignItems: "center",
    justifyContent: "center",
  },
  heroCameraBadgeText: { fontSize: 13 },
  title: { color: "#3d3327", fontSize: 22, fontWeight: "800", textAlign: "center", marginTop: 6 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10, justifyContent: "center" },
  chip: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 14, paddingHorizontal: 10, paddingVertical: 5, maxWidth: "100%" },
  chipUser: { backgroundColor: "#e3efe6", borderColor: "#d5e6d9" },
  chipText: { color: "#9a8b72", fontSize: 12, fontWeight: "700" },
  chipTextUser: { color: "#2f7d4f" },
  sectionTitle: { color: "#3d3327", fontWeight: "800", fontSize: 15, marginTop: 20, marginBottom: 8 },
  card: { backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", padding: 12 },
  ingRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  ingMark: { fontWeight: "900", width: 22, fontSize: 14 },
  ingMarkOk: { color: "#2f7d4f" },
  ingMarkNo: { color: "#b3401e" },
  ingName: { color: "#3d3327", fontSize: 14, flex: 1 },
  ingGrams: { color: "#9a8b72", fontSize: 12, fontWeight: "600" },
  step: { color: "#3d3327", fontSize: 14, lineHeight: 20, marginBottom: 8 },
  stepNum: { fontWeight: "800", color: "#2f7d4f" },
  buttonRow: { flexDirection: "row", gap: 10, marginTop: 24 },
  primaryBtn: { flex: 1, backgroundColor: "#2f7d4f", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  primaryBtnText: { color: "#fff", fontWeight: "800" },
  secondaryBtn: { flex: 1, backgroundColor: "#fffdf8", borderWidth: 1.5, borderColor: "#d5e6d9", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  secondaryBtnText: { color: "#2f7d4f", fontWeight: "800" },
  deleteText: { color: "#b3401e", textAlign: "center", fontWeight: "700", marginTop: 18, padding: 8 },
  qrBackdrop: { flex: 1, backgroundColor: "rgba(61,51,39,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  qrCard: { width: "100%", maxWidth: 340, backgroundColor: "#fffdf8", borderRadius: 20, padding: 20, alignItems: "center" },
  qrTitle: { color: "#3d3327", fontSize: 16, fontWeight: "800", marginBottom: 14, textAlign: "center" },
  qrBox: { padding: 12, borderRadius: 12, backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf" },
  qrNote: { color: "#9a8b72", fontSize: 12, textAlign: "center", marginTop: 12, lineHeight: 17 },
  qrClose: { backgroundColor: "#2f7d4f", borderRadius: 20, paddingVertical: 10, paddingHorizontal: 28, marginTop: 14 },
  qrCloseText: { color: "#fff", fontWeight: "800" },
});
