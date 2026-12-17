import { useFocusEffect, useLocalSearchParams, Stack } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { badgeInfo } from "../lib/badge";
import { daysUntil, formatDate } from "../lib/dates";
import {
  deleteStoredImage,
  requestAndPickImage,
  storeImageCopy,
} from "../lib/images";
import {
  clearScans,
  loadScans,
  removeScan,
  Scan,
  updateScan,
} from "../lib/storage";

const SOON_DAYS = 7;

/** Vollbild-Liste des Bestands ("alle") bzw. der bald ablaufenden
 * Produkte ("soon") — mit Löschen einzelner ausgewählter Produkte
 * und Alles-Löschen. */
export default function JournalListScreen() {
  const params = useLocalSearchParams<{ mode?: string }>();
  const mode = params.mode === "soon" ? "soon" : "all";
  const [scans, setScans] = useState<Scan[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const refresh = useCallback(() => {
    loadScans().then(setScans);
  }, []);
  useFocusEffect(refresh);

  const items = useMemo(() => {
    const open = scans.filter((s) => !s.consumedAt);
    if (mode === "soon") {
      return open
        .filter(
          (s) => s.expiresAt !== undefined && daysUntil(s.expiresAt) <= SOON_DAYS
        )
        .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
    }
    return open;
  }, [scans, mode]);

  const toggleSelect = (ts: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(ts)) next.delete(ts);
      else next.add(ts);
      return next;
    });

  // Produktbild direkt hier ändern (wie in der Bestands-Übersicht)
  const setProductImage = async (item: Scan, useCamera: boolean) => {
    const uri = await requestAndPickImage(useCamera);
    if (!uri) return;
    try {
      const dest = await storeImageCopy(
        uri,
        `product-${item.timestamp}`,
        item.imageUrl
      );
      await updateScan(item.timestamp, { imageUrl: dest });
      refresh();
    } catch {
      Alert.alert("Fehler", "Das Bild konnte nicht gespeichert werden.");
    }
  };

  const removeProductImage = async (item: Scan) => {
    await deleteStoredImage(item.imageUrl);
    await updateScan(item.timestamp, { imageUrl: undefined });
    refresh();
  };

  const changeProductImage = (item: Scan) => {
    Alert.alert("Produktbild ändern", item.name ?? `#${item.code}`, [
      { text: "📷 Kamera", onPress: () => setProductImage(item, true) },
      { text: "🖼 Galerie", onPress: () => setProductImage(item, false) },
      ...(item.imageUrl
        ? [
            {
              text: "Bild entfernen",
              style: "destructive" as const,
              onPress: () => removeProductImage(item),
            },
          ]
        : []),
      { text: "Abbrechen", style: "cancel" as const },
    ]);
  };

  const deleteSelected = () => {
    if (selected.size === 0) return;
    Alert.alert(
      "Ausgewählte Produkte löschen?",
      `${selected.size} Produkt${selected.size === 1 ? "" : "e"} wird/werden entfernt.`,
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            for (const ts of selected) await removeScan(ts);
            setSelected(new Set());
            refresh();
          },
        },
      ]
    );
  };

  const deleteAll = () => {
    if (items.length === 0) return;
    Alert.alert(
      mode === "soon"
        ? "Alle hier gelisteten Produkte löschen?"
        : "Bestand löschen?",
      mode === "soon"
        ? `Alle ${items.length} Produkte, die bald ablaufen, werden entfernt.`
        : "Alle erfassten Produkte werden entfernt — auch verbrauchte.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            if (mode === "soon") {
              for (const it of items) await removeScan(it.timestamp);
            } else {
              await clearScans();
            }
            setSelected(new Set());
            refresh();
          },
        },
      ]
    );
  };

  const renderItem = ({ item }: { item: Scan }) => {
    const left = item.expiresAt ? daysUntil(item.expiresAt) : null;
    const badge = badgeInfo(left);
    const isSelected = selected.has(item.timestamp);
    return (
      <Pressable
        style={({ pressed }) => [
          styles.row,
          isSelected && styles.rowSelected,
          pressed && styles.rowPressed,
        ]}
        onPress={() => toggleSelect(item.timestamp)}
      >
        <View style={[styles.selectCircle, isSelected && styles.selectCircleOn]}>
          {isSelected && <Text style={styles.selectCheck}>✓</Text>}
        </View>
        {item.imageUrl ? (
          <Pressable onPress={() => changeProductImage(item)}>
            <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
          </Pressable>
        ) : (
          <Pressable onPress={() => changeProductImage(item)}>
            <View style={styles.thumbFallback}>
              <Text style={styles.thumbEmoji}>📦</Text>
            </View>
          </Pressable>
        )}
        <View style={styles.itemInfo}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {item.name ?? `Unbekanntes Produkt #${item.code}`}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {[
              item.brand,
              item.quantity,
              item.expiresAt !== undefined
                ? `MHD ${formatDate(item.expiresAt)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        {badge && (
          <View
            style={[
              styles.badge,
              badge.style === "rot"
                ? styles.badgeRot
                : badge.style === "gelb"
                  ? styles.badgeGelb
                  : styles.badgeGruen,
            ]}
          >
            <Text style={styles.badgeText}>{badge.text}</Text>
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <Stack.Screen
        options={{ title: mode === "soon" ? "Läuft bald ab" : "Gesamter Bestand" }}
      />
      <Text style={styles.hint}>
        {mode === "soon"
          ? "Alle Produkte, die in den nächsten 7 Tagen ablaufen. Antippen zum Auswählen, dann unten löschen."
          : "Dein gesamter Bestand. Antippen zum Auswählen, dann unten löschen."}
      </Text>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.timestamp)}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {mode === "soon"
              ? "Nichts läuft in den nächsten 7 Tagen ab. 🎉"
              : "Bestand leer — scanne etwas oder lege ein Produkt an."}
          </Text>
        }
        contentContainerStyle={items.length === 0 ? styles.emptyList : undefined}
      />

      <View style={styles.bottomBar}>
        {selected.size > 0 && (
          <Pressable style={styles.deleteSelBtn} onPress={deleteSelected}>
            <Text style={styles.deleteSelText}>
              🗑 {selected.size} löschen
            </Text>
          </Pressable>
        )}
        <Pressable
          style={[styles.deleteAllBtn, items.length === 0 && styles.btnDisabled]}
          onPress={deleteAll}
        >
          <Text style={styles.deleteAllText}>
            {mode === "soon" ? "Alles hier löschen" : "Bestand löschen"}
          </Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec", paddingHorizontal: 16 },
  hint: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: 4, marginBottom: 8 },
  empty: { color: "#9a8b72", textAlign: "center", marginTop: 24 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 10, backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", marginBottom: 8 },
  rowSelected: { borderColor: "#b3401e", borderWidth: 2, backgroundColor: "#fbeee8" },
  rowPressed: { backgroundColor: "#f3ead9" },
  selectCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#d9c9a8", marginRight: 8, alignItems: "center", justifyContent: "center" },
  selectCircleOn: { backgroundColor: "#b3401e", borderColor: "#b3401e" },
  selectCheck: { color: "#fff", fontSize: 13, fontWeight: "900" },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb" },
  thumbFallback: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb", alignItems: "center", justifyContent: "center" },
  thumbEmoji: { fontSize: 18 },
  itemInfo: { flex: 1, marginHorizontal: 10 },
  rowTitle: { color: "#3d3327", fontSize: 15, fontWeight: "700" },
  rowSub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeRot: { backgroundColor: "#fbe3d8" },
  badgeGelb: { backgroundColor: "#f5e8c8" },
  badgeGruen: { backgroundColor: "#e3efe6" },
  badgeText: { fontSize: 10.5, fontWeight: "800", color: "#6d5f4b" },
  bottomBar: { flexDirection: "row", gap: 8, paddingVertical: 10 },
  deleteSelBtn: { backgroundColor: "#b3401e", borderRadius: 20, paddingVertical: 12, paddingHorizontal: 16, justifyContent: "center" },
  deleteSelText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  deleteAllBtn: { flex: 1, backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#e5b9a5", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  deleteAllText: { color: "#b3401e", fontWeight: "800", fontSize: 13 },
  btnDisabled: { opacity: 0.4 },
});
