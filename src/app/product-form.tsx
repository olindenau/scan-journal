import DateTimePicker from "@react-native-community/datetimepicker";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  deleteStoredImage,
  requestAndPickImage,
  storeImageCopy,
} from "../lib/images";
import { appendScan, loadScans, updateScan } from "../lib/storage";
import { scheduleMhdReminder } from "../lib/reminders";

/** Produkt ohne Barcode manuell anlegen — oder über die Parameter
 * ts=<timestamp> ein vorhandenes Produkt bearbeiten. */
export default function ProductFormScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ts?: string }>();
  const editTs = params.ts ? Number(params.ts) : null;
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [quantity, setQuantity] = useState("");
  const [date, setDate] = useState(new Date());
  const [hasDate, setHasDate] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageChanged, setImageChanged] = useState(false);

  // Bearbeiten: vorhandenes Produkt in die Felder laden
  useEffect(() => {
    if (editTs === null || Number.isNaN(editTs)) return;
    loadScans().then((scans) => {
      const s = scans.find((x) => x.timestamp === editTs);
      if (!s) return;
      setName(s.name ?? "");
      setBrand(s.brand ?? "");
      setQuantity(s.quantity ?? "");
      if (s.expiresAt !== undefined) {
        setHasDate(true);
        setDate(new Date(s.expiresAt));
      }
      setImageUrl(s.imageUrl ?? null);
    });
  }, [editTs]);

  const chooseImage = async (useCamera: boolean) => {
    const uri = await requestAndPickImage(useCamera);
    if (!uri) return;
    try {
      const dest = await storeImageCopy(
        uri,
        editTs !== null ? `product-${editTs}` : "product-neu",
        imageUrl
      );
      setImageUrl(dest);
      setImageChanged(true);
    } catch {
      setImageUrl(uri);
      setImageChanged(true);
    }
  };

  const save = async () => {
    const cleanName = name.trim();
    if (!cleanName) {
      Alert.alert("Name fehlt", "Bitte gib dem Produkt einen Namen.");
      return;
    }
    const patch = {
      name: cleanName,
      brand: brand.trim() || undefined,
      quantity: quantity.trim() || undefined,
      expiresAt: hasDate ? date.getTime() : undefined,
      ...(imageChanged ? { imageUrl: imageUrl ?? undefined } : {}),
    };
    const ts = editTs ?? Date.now();
    if (editTs !== null) {
      await updateScan(editTs, patch);
    } else {
      await appendScan({
        code: "manuell",
        ...patch,
        timestamp: ts,
      });
    }
    // MHD-Erinnerung (falls aktiviert) an den gespeicherten Stand angleichen
    await scheduleMhdReminder(ts);
    // Zurück zur Bestandsliste
    router.back();
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <Stack.Screen
        options={{
          title: editTs !== null ? "Produkt bearbeiten" : "Produkt anlegen",
        }}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.label}>Name *</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="z. B. Kartoffeln lose"
          placeholderTextColor="#9a8b72"
        />

        <Text style={styles.label}>Marke / Herkunft (optional)</Text>
        <TextInput
          style={styles.input}
          value={brand}
          onChangeText={setBrand}
          placeholder="z. B. Markt um die Ecke"
          placeholderTextColor="#9a8b72"
        />

        <Text style={styles.label}>Menge (optional, z. B. „1 kg", „6 Stück")</Text>
        <TextInput
          style={styles.input}
          value={quantity}
          onChangeText={setQuantity}
          placeholder="z. B. 500 g"
          placeholderTextColor="#9a8b72"
        />

        <Text style={styles.label}>Bild (optional)</Text>
        <View style={styles.imgRow}>
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.imgPreview} />
          ) : (
            <View style={[styles.imgPreview, styles.imgPreviewEmpty]}>
              <Text style={styles.imgPreviewEmoji}>📦</Text>
            </View>
          )}
          <View style={styles.imgButtons}>
            <Pressable style={styles.imgBtn} onPress={() => chooseImage(true)}>
              <Text style={styles.imgBtnText}>📷 Kamera</Text>
            </Pressable>
            <Pressable style={styles.imgBtn} onPress={() => chooseImage(false)}>
              <Text style={styles.imgBtnText}>🖼 Galerie</Text>
            </Pressable>
            {imageUrl && (
              <Pressable
                style={styles.imgBtnClear}
                onPress={async () => {
                  await deleteStoredImage(imageUrl);
                  setImageUrl(null);
                  setImageChanged(true);
                }}
              >
                <Text style={styles.imgBtnClearText}>Bild entfernen</Text>
              </Pressable>
            )}
          </View>
        </View>

        <Text style={styles.label}>Mindesthaltbarkeit</Text>
        {hasDate ? (
          <>
            <Text style={styles.datePreview}>
              MHD: {date.toLocaleDateString("de-DE")}
            </Text>
            {Platform.OS === "ios" ? (
              <DateTimePicker
                value={date}
                mode="date"
                display="spinner"
                  themeVariant="light"
                onChange={(_, d) => d && setDate(d)}
              />
            ) : (
              showPicker && (
                <DateTimePicker
                  value={date}
                  mode="date"
                  display="default"
                  themeVariant="light"
                  onChange={(_, d) => {
                    setShowPicker(false);
                    if (d) setDate(d);
                  }}
                />
              )
            )}
            <View style={styles.row}>
              {Platform.OS === "android" && (
                <Pressable
                  style={styles.smallBtn}
                  onPress={() => setShowPicker(true)}
                >
                  <Text style={styles.smallBtnText}>Datum ändern</Text>
                </Pressable>
              )}
              <Pressable
                style={styles.smallBtn}
                onPress={() => setHasDate(false)}
              >
                <Text style={styles.smallBtnTextRemove}>MHD entfernen</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <Pressable
              style={styles.setDateBtn}
              onPress={() => {
                setHasDate(true);
                if (Platform.OS === "android") setShowPicker(true);
              }}
            >
              <Text style={styles.setDateBtnText}>MHD setzen (optional)</Text>
            </Pressable>
          </>
        )}

        <Pressable
          style={[styles.saveBtn, !name.trim() && styles.saveBtnDisabled]}
          onPress={save}
        >
          <Text style={styles.saveBtnText}>
            {editTs !== null ? "Änderungen speichern" : "Zum Bestand hinzufügen"}
          </Text>
        </Pressable>
        <Text style={styles.note}>
          Manuelle Produkte erscheinen wie gescannte im Bestand — für die
          Rezept-Suche zählt der Name (Schlüsselwort-Matching).
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 40 },
  label: { color: "#3d3327", fontWeight: "800", fontSize: 13, marginTop: 14, marginBottom: 6 },
  input: { backgroundColor: "#fffdf8", color: "#3d3327", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  datePreview: { color: "#2f7d4f", fontWeight: "800", marginBottom: 6 },
  imgRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  imgPreview: { width: 72, height: 72, borderRadius: 16, backgroundColor: "#f3e3cb" },
  imgPreviewEmpty: { alignItems: "center", justifyContent: "center" },
  imgPreviewEmoji: { fontSize: 32 },
  imgButtons: { gap: 8 },
  imgBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingVertical: 7, paddingHorizontal: 12, alignSelf: "flex-start" },
  imgBtnText: { color: "#2f7d4f", fontSize: 13, fontWeight: "800" },
  imgBtnClear: { alignSelf: "flex-start" },
  imgBtnClearText: { color: "#b3401e", fontSize: 12, fontWeight: "700" },
  row: { flexDirection: "row", gap: 10, marginTop: 8 },
  smallBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  smallBtnText: { color: "#2f7d4f", fontWeight: "700", fontSize: 12 },
  smallBtnTextRemove: { color: "#b3401e", fontWeight: "700", fontSize: 12 },
  setDateBtn: { backgroundColor: "#e3efe6", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  setDateBtnText: { color: "#2f7d4f", fontWeight: "800" },
  saveBtn: { backgroundColor: "#2f7d4f", borderRadius: 22, paddingVertical: 14, alignItems: "center", marginTop: 24 },
  saveBtnDisabled: { opacity: 0.4 },
  saveBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  note: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: 14, textAlign: "center" },
});
