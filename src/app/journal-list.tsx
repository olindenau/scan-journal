import { useFocusEffect, useLocalSearchParams, useRouter, Stack } from "expo-router";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { badgeInfo } from "../lib/badge";
import { daysUntil, formatDate } from "../lib/dates";
import { SORT_OPTIONS, SortMode, sortLabel } from "../lib/sortOptions";
import { SortPicker } from "../components/SortPicker";
import {
  doExportBestand,
  showImportBestand,
} from "../lib/backupMenu";
import {
  clearScans,
  loadScans,
  persistScans,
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
  const mode =
    params.mode === "soon"
      ? "soon"
      : params.mode === "consumed"
        ? "consumed"
        : "all";
  const router = useRouter();
  const [scans, setScans] = useState<Scan[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [sortMode, setSortMode] = useState<SortMode>("mhd-asc");
  const [query, setQuery] = useState("");

  const refresh = useCallback(() => {
    loadScans().then(setScans);
  }, []);
  useFocusEffect(refresh);

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (s: Scan) =>
      !q ||
      [s.name, s.brand, s.quantity, s.categories, `#${s.code}`]
        .filter(Boolean)
        .some((f) => String(f).toLowerCase().includes(q));
    const nameOf = (s: Scan) => s.name ?? `Unbekanntes Produkt #${s.code}`;
    if (mode === "soon") {
      return scans
        .filter(
          (s) =>
            !s.consumedAt &&
            s.expiresAt !== undefined &&
            daysUntil(s.expiresAt) <= SOON_DAYS &&
            matches(s)
        )
        .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
    }
    if (mode === "consumed") {
      return scans
        .filter((s) => s.consumedAt && matches(s))
        .sort((a, b) => (b.consumedAt ?? 0) - (a.consumedAt ?? 0));
    }
    const key = (s: Scan) =>
      s.expiresAt !== undefined ? daysUntil(s.expiresAt) : null;
    const byMhd = (a: Scan, b: Scan, asc: boolean) => {
      const ka = key(a);
      const kb = key(b);
      if (ka === null && kb === null) return 0;
      if (ka === null) return 1;
      if (kb === null) return -1;
      return asc ? ka - kb : kb - ka;
    };
    const byName = (a: Scan, b: Scan, asc: boolean) =>
      asc
        ? nameOf(a).localeCompare(nameOf(b), "de")
        : nameOf(b).localeCompare(nameOf(a), "de");
    const cmp = (a: Scan, b: Scan) => {
      switch (sortMode) {
        case "mhd-asc":
          return byMhd(a, b, true);
        case "mhd-desc":
          return byMhd(a, b, false);
        case "name-asc":
          return byName(a, b, true);
        case "name-desc":
          return byName(a, b, false);
        case "added":
          return b.timestamp - a.timestamp;
      }
    };
    return scans
      .filter((s) => !s.consumedAt && matches(s))
      .sort(cmp);
  }, [scans, mode, sortMode, query]);

  const [sortOpen, setSortOpen] = useState(false);

  const toggleSelect = (ts: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(ts)) next.delete(ts);
      else next.add(ts);
      return next;
    });

  const askMenu = () => {
    Alert.alert(
      mode === "soon"
        ? "Läuft bald ab"
        : mode === "consumed"
          ? "Verbrauchte"
          : "Gesamter Bestand",
      undefined,
      [
        ...(mode === "all"
          ? [
              {
                text: "📤 Bestand exportieren",
                onPress: () => doExportBestand(),
              },
              {
                text: "📥 Bestand importieren",
                onPress: () => showImportBestand(refresh),
              },
            ]
          : []),
        {
          text:
            mode === "soon"
              ? "🗑 Alles hier löschen"
              : mode === "consumed"
                ? "🗑 Verbrauchte löschen"
                : "🗑 Bestand löschen",
          style: "destructive" as const,
          onPress: deleteAll,
        },
        // Android.Alert zeigt maximal 3 Buttons — bei "all" wäre
        // "Abbrechen" der vierte und würde verloren gehen. Dort lässt
        // sich der Dialog über Zurück/Tipp außerhalb schließen.
        ...(mode === "all"
          ? []
          : [{ text: "Abbrechen", style: "cancel" as const }]),
      ]
    );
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
            } else if (mode === "consumed") {
              const all = await loadScans();
              await persistScans(all.filter((s) => !s.consumedAt));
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
    const consumed = mode === "consumed";
    const openEdit = () =>
      router.push({
        pathname: "/product-form",
        params: { ts: String(item.timestamp) },
      });
    const confirmDelete = () =>
      Alert.alert("Produkt löschen?", item.name ?? `#${item.code}`, [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Löschen",
          style: "destructive",
          onPress: async () => {
            await removeScan(item.timestamp);
            refresh();
          },
        },
      ]);
    const markConsumed = async () => {
      await updateScan(item.timestamp, { consumedAt: Date.now() });
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(item.timestamp);
        return next;
      });
      refresh();
    };
    return (
      <View style={[styles.row, !consumed && isSelected && styles.rowSelected]}>
        {!consumed && (
          <Pressable style={styles.selectBtn} onPress={() => toggleSelect(item.timestamp)}>
            <View style={[styles.selectCircle, isSelected && styles.selectCircleOn]}>
              {isSelected && <Text style={styles.selectCheck}>✓</Text>}
            </View>
          </Pressable>
        )}
        <Pressable
          style={({ pressed }) => [styles.rowMain, pressed && styles.rowPressed]}
          onPress={openEdit}
          onLongPress={confirmDelete}
        >
          {item.imageUrl ? (
            <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
          ) : (
            <View style={styles.thumbFallback}>
              <Text style={styles.thumbEmoji}>📦</Text>
            </View>
          )}
        <View style={styles.itemInfo}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {item.name ?? `Unbekanntes Produkt #${item.code}`}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {[
              item.brand,
              item.quantity,
              item.scansCount && item.scansCount > 1
                ? `×${item.scansCount} gescannt`
                : null,
              consumed && item.consumedAt !== undefined
                ? `verbraucht am ${formatDate(item.consumedAt)}`
                : item.expiresAt !== undefined
                  ? `MHD ${formatDate(item.expiresAt)}`
                  : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
          {!consumed && (
            <View style={styles.editBtn}>
              <Text style={styles.editBtnText}>✏️</Text>
            </View>
          )}
        </Pressable>
        <View style={styles.divider} />
        {consumed ? (
          <Pressable
            style={styles.rowAction}
            onPress={async () => {
              await updateScan(item.timestamp, { consumedAt: undefined });
              refresh();
            }}
          >
            <Text style={styles.restoreBtnText}>↩ Rückgängig</Text>
          </Pressable>
        ) : (
          <Pressable
            style={({ pressed }) => [
              styles.rowAction,
              pressed && styles.rowActionPressed,
            ]}
            onPress={markConsumed}
          >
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
            <Text style={styles.consumeBtnText}>✓ Verbraucht</Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <Stack.Screen
        options={{
          title:
            mode === "soon"
              ? "Läuft bald ab"
              : mode === "consumed"
                ? "Verbrauchte"
                : "Gesamter Bestand",
          // Zerstörerische Aktionen liegen bewusst versteckt im "⋯"-Menü,
          // nicht als dauerhaft sichtbarer Button.
          headerRight: () => (
            <Pressable onPress={askMenu} hitSlop={8}>
              <Text style={styles.menuBtn}>⋯</Text>
            </Pressable>
          ),
        }}
      />
      <Text style={styles.hint}>
        {mode === "soon"
          ? "Alle Produkte, die in den nächsten 7 Tagen ablaufen. Antippen zum Auswählen — unten Rezepte finden oder löschen. Alles löschen findest du oben unter „⋯“."
          : mode === "consumed"
            ? "Bereits verbrauchte Produkte. „↩ Rückgängig“ nimmt sie wieder in den Bestand auf. Löschen findest du oben unter „⋯“."
            : "Dein gesamter Bestand. Antippen zum Auswählen — unten Rezepte finden oder löschen. Bestand löschen findest du oben unter „⋯“."}
      </Text>

      <View style={styles.toolbar}>
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="🔍 Suchen (Name, Marke …)"
          placeholderTextColor="#9a8b72"
          autoCorrect={false}
        />
        {mode === "all" && (
          <Pressable style={styles.sortBtn} onPress={() => setSortOpen(true)}>
            <Text style={styles.sortBtnText}>⇅ {sortLabel(sortMode)}</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => String(item.timestamp)}
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {mode === "soon"
              ? "Nichts läuft in den nächsten 7 Tagen ab. 🎉"
              : mode === "consumed"
                ? "Noch nichts verbraucht."
                : "Bestand leer — scanne etwas oder lege ein Produkt an."}
          </Text>
        }
        contentContainerStyle={items.length === 0 ? styles.emptyList : undefined}
      />

      {mode !== "consumed" && selected.size > 0 && (
        <View style={styles.bottomBar}>
          <Pressable
            style={styles.cookBtn}
            onPress={() =>
              router.push({
                pathname: "/recipes",
                params: { ids: [...selected].join(",") },
              })
            }
          >
            <Text style={styles.cookBtnText}>
              🍳 Rezepte finden ({selected.size})
            </Text>
          </Pressable>
          <Pressable style={styles.deleteSelBtn} onPress={deleteSelected}>
            <Text style={styles.deleteSelText}>🗑 {selected.size}</Text>
          </Pressable>
        </View>
      )}
      <SortPicker
        visible={sortOpen}
        current={sortMode}
        onSelect={setSortMode}
        onClose={() => setSortOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec", paddingHorizontal: 16 },
  hint: { color: "#9a8b72", fontSize: 12, lineHeight: 17, marginTop: 4, marginBottom: 8 },
  toolbar: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  searchInput: { flex: 1, backgroundColor: "#fffdf8", color: "#3d3327", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", paddingHorizontal: 12, paddingVertical: 9, fontSize: 14 },
  sortBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 9 },
  sortBtnText: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
  empty: { color: "#9a8b72", textAlign: "center", marginTop: 24 },
  emptyList: { flexGrow: 1, justifyContent: "center" },
  row: { flexDirection: "row", alignItems: "stretch", backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", marginBottom: 8, overflow: "hidden" },
  rowSelected: { borderColor: "#b3401e", borderWidth: 2, backgroundColor: "#fbeee8" },
  rowPressed: { backgroundColor: "#f3ead9" },
  selectBtn: { justifyContent: "center", paddingLeft: 10 },
  rowMain: { flex: 1, flexDirection: "row", alignItems: "center", paddingVertical: 10, minHeight: 76 },
  divider: { width: 1, backgroundColor: "#ece2cf", alignSelf: "stretch" },
  rowAction: { backgroundColor: "#eef5ee", justifyContent: "center", alignItems: "center", paddingHorizontal: 10, paddingVertical: 8, gap: 4, minWidth: 88 },
  rowActionPressed: { backgroundColor: "#dcebe0" },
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
  editBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 12, paddingVertical: 6, paddingHorizontal: 8, marginRight: 10 },
  editBtnText: { fontSize: 18 },
  consumeBtnText: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
  restoreBtn: { backgroundColor: "#e3efe6", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 10 },
  restoreBtnText: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
  bottomBar: { flexDirection: "row", gap: 8, paddingVertical: 10 },
  cookBtn: { flex: 1, backgroundColor: "#2f7d4f", borderRadius: 20, paddingVertical: 13, alignItems: "center" },
  cookBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  deleteSelBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#e5b9a5", borderRadius: 20, paddingHorizontal: 14, justifyContent: "center" },
  deleteSelText: { color: "#b3401e", fontWeight: "800", fontSize: 13 },
  menuBtn: { color: "#3d3327", fontSize: 22, fontWeight: "800", paddingHorizontal: 8 },
});
