import { useRouter, useFocusEffect } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { badgeInfo } from "../../lib/badge";
import { daysUntil, formatDate } from "../../lib/dates";
import {
  deleteStoredImage,
  requestAndPickImage,
  storeImageCopy,
} from "../../lib/images";
import { loadScans, updateScan, Scan } from "../../lib/storage";
import { SORT_OPTIONS, SortMode, sortLabel } from "../../lib/sortOptions";
import { showBestandBackupMenu } from "../../lib/backupMenu";

const SOON_DAYS = 7;
/** Wie viele Einträge die Übersicht je Sektion zeigt — den Rest gibt es
 * auf der Vollbild-Seite (journal-list). */
const PREVIEW_COUNT = 3;

export default function JournalScreen() {
  const router = useRouter();
  const [scans, setScans] = useState<Scan[]>([]);
  const [sortMode, setSortMode] = useState<SortMode>("mhd-asc");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const refresh = React.useCallback(() => {
    loadScans().then(setScans);
  }, []);

  // Bei jedem Fokus neu laden — wichtig, damit nach dem manuellen
  // Anlegen (product-form) die Liste sofort aktuell ist.
  useFocusEffect(refresh);

  // Abgeleitete Sichten — Bestand wird nie gespeichert, nur berechnet:
  const view = useMemo(() => {
    const open = scans.filter((s) => !s.consumedAt);
    const consumed = scans.filter((s) => s.consumedAt);
    const soon = open
      .filter((s) => s.expiresAt !== undefined && daysUntil(s.expiresAt) <= SOON_DAYS)
      .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
    const recognized = scans.filter((s) => s.name).length;
    const rate = scans.length > 0 ? Math.round((recognized / scans.length) * 100) : null;
    return { open, consumed, soon, rate };
  }, [scans]);

  // Suche + Sortierung: Standard ist MHD aufsteigend (bald zuerst);
  // Produkte ohne MHD stehen bei MHD-Sortierung immer hinten.
  const sortedOpen = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q
      ? view.open.filter((s) =>
          [
            s.name,
            s.brand,
            s.quantity,
            s.categories,
            `#${s.code}`,
          ]
            .filter(Boolean)
            .some((f) => String(f).toLowerCase().includes(q))
        )
      : view.open;
    const key = (s: Scan) =>
      s.expiresAt !== undefined ? daysUntil(s.expiresAt) : null;
    const nameOf = (s: Scan) => s.name ?? `Unbekanntes Produkt #${s.code}`;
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
    return [...filtered].sort((a, b) => {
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
    });
  }, [view.open, sortMode, query]);

  const askSortMode = () => {
    Alert.alert(
      "Sortieren",
      undefined,
      [
        ...SORT_OPTIONS.map((o) => ({
          text: `${sortMode === o.key ? "✓ " : ""}${o.label}`,
          onPress: () => setSortMode(o.key),
        })),
        { text: "Abbrechen", style: "cancel" as const },
      ]
    );
  };

  const toggleSelect = (ts: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(ts)) next.delete(ts);
      else next.add(ts);
      return next;
    });

  const markConsumed = (scan: Scan) =>
    updateScan(scan.timestamp, { consumedAt: Date.now() }).then(() => {
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(scan.timestamp);
        return next;
      });
      refresh();
    });

  // Eigenes Produktbild setzen — direkt aus der Bestandsliste heraus.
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

  const renderOpenItem = (item: Scan) => {
    const left = item.expiresAt ? daysUntil(item.expiresAt) : null;
    const badge = badgeInfo(left);
    const isSelected = selected.has(item.timestamp);
    return (
      <Pressable
        key={String(item.timestamp)}
        style={({ pressed }) => [
          styles.row,
          isSelected && styles.rowSelected,
          pressed && styles.rowPressed,
        ]}
        onPress={() => toggleSelect(item.timestamp)}
        onLongPress={() =>
          Alert.alert("Scan löschen?", item.name ?? `#${item.code}`, [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Löschen",
              style: "destructive",
              onPress: async () => {
                const { removeScan } = await import("../../lib/storage");
                await removeScan(item.timestamp);
                refresh();
              },
            },
          ])
        }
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
              item.scansCount && item.scansCount > 1
                ? `×${item.scansCount} gescannt`
                : null,
              item.expiresAt !== undefined
                ? `MHD ${formatDate(item.expiresAt)}`
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        <View style={styles.itemRight}>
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
              <Text
                style={[
                  styles.badgeText,
                  badge.style === "rot"
                    ? styles.badgeTextRot
                    : badge.style === "gelb"
                      ? styles.badgeTextGelb
                      : styles.badgeTextGruen,
                ]}
              >
                {badge.text}
              </Text>
            </View>
          )}
          <View style={styles.rowBtns}>
            <Pressable
              style={styles.editBtn}
              onPress={(e) => {
                e.stopPropagation();
                router.push({
                  pathname: "/product-form",
                  params: { ts: String(item.timestamp) },
                });
              }}
            >
              <Text style={styles.editBtnText}>✏️</Text>
            </Pressable>
            <Pressable
              style={styles.consumeBtn}
              onPress={(e) => {
                e.stopPropagation();
                markConsumed(item);
              }}
            >
              <Text style={styles.consumeBtnText}>Verbraucht</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    );
  };

  // Eine Zeile der durchgängigen Liste: Entweder ein Produkt oder ein
  // "Alle anzeigen"-Einstieg in die Vollbild-Liste.
  type Row =
    | { kind: "scan"; scan: Scan }
    | { kind: "seeAll"; target: "soon" | "all"; count: number };

  const sections = useMemo(() => {
    const rows: Row[] = [];
    if (view.soon.length > 0) {
      for (const s of view.soon.slice(0, PREVIEW_COUNT))
        rows.push({ kind: "scan", scan: s });
      if (view.soon.length > PREVIEW_COUNT)
        rows.push({
          kind: "seeAll",
          target: "soon",
          count: view.soon.length,
        });
    }
    const bestandRows: Row[] = (query.trim()
      ? sortedOpen
      : sortedOpen.slice(0, PREVIEW_COUNT)
    ).map((s) => ({ kind: "scan", scan: s }));
    if (query.trim() === "" && sortedOpen.length > PREVIEW_COUNT)
      bestandRows.push({
        kind: "seeAll",
        target: "all",
        count: sortedOpen.length,
      });
    return [
      { key: "soon", data: rows },
      { key: "bestand", data: bestandRows },
    ];
  }, [view.soon, sortedOpen, query]);

  const renderRow = ({ item }: { item: Row }) => {
    if (item.kind === "scan") return renderOpenItem(item.scan);
    return (
      <Pressable
        style={styles.seeAllBtn}
        onPress={() =>
          router.push({
            pathname: "/journal-list",
            params: { mode: item.target },
          })
        }
      >
        <Text style={styles.seeAllText}>
          Alle anzeigen ({item.count}) →
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <SectionList
        sections={sections}
        keyExtractor={(item) =>
          item.kind === "scan"
            ? String(item.scan.timestamp)
            : `seeAll-${item.target}`
        }
        renderItem={renderRow}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          <View style={styles.statsCard}>
            <Text style={styles.statsLabel}>
              Bestand: {view.open.length} offen · {view.consumed.length}{" "}
              verbraucht
            </Text>
            <Text style={styles.statsValue}>
              {view.rate === null
                ? "Noch keine Scans"
                : `Erkennungsrate: ${view.rate} %`}
            </Text>
            {view.consumed.length > 0 && (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/journal-list",
                    params: { mode: "consumed" },
                  })
                }
              >
                <Text style={styles.consumedLink}>
                  Verbrauchte ({view.consumed.length}) anzeigen →
                </Text>
              </Pressable>
            )}
          </View>
        }
        renderSectionHeader={({ section }) =>
          section.key === "soon" ? (
            <Text style={styles.sectionTitle}>
              Läuft bald ab ({view.soon.length})
            </Text>
          ) : (
            <View>
              <Text style={styles.sectionTitle}>
                Bestand ({view.open.length})
              </Text>
              <View style={styles.sectionActions}>
                <Pressable style={styles.sortBtn} onPress={askSortMode}>
                  <Text style={styles.sortBtnText}>
                    ⇅ {sortLabel(sortMode)}
                  </Text>
                </Pressable>
                <Pressable
                  style={styles.addBtn}
                  onPress={() => router.push("/product-form")}
                >
                  <Text style={styles.addBtnText}>＋ Produkt</Text>
                </Pressable>
                {/* Export/Import immer erreichbar — auch bei leerem Bestand */}
                <Pressable
                  style={styles.menuBtn}
                  onPress={() => showBestandBackupMenu(refresh)}
                >
                  <Text style={styles.menuBtnText}>⋯</Text>
                </Pressable>
              </View>
              {view.open.length > 5 && (
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="🔍 Bestand durchsuchen (Name, Marke …)"
                  placeholderTextColor="#9a8b72"
                  autoCorrect={false}
                />
              )}
            </View>
          )
        }
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.empty}>
              Bestand leer – scanne etwas, oder lege ein Produkt an. 🎉
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                style={styles.addBtn}
                onPress={() => router.push("/product-form")}
              >
                <Text style={styles.addBtnText}>＋ Produkt</Text>
              </Pressable>
              <Pressable
                style={styles.sortBtn}
                onPress={() => router.navigate("/index")}
              >
                <Text style={styles.sortBtnText}>🔍 Scannen</Text>
              </Pressable>
            </View>
          </View>
        }
      />

      {selected.size > 0 && (
        <View style={styles.cookBar}>
          <Pressable
            style={styles.cookClear}
            onPress={() => setSelected(new Set())}
          >
            <Text style={styles.cookClearText}>× Abwählen</Text>
          </Pressable>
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
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec", paddingHorizontal: 16 },
  listContent: { paddingBottom: 8 },
  statsCard: { backgroundColor: "#fffdf8", borderRadius: 16, padding: 14, marginTop: 8, borderWidth: 1, borderColor: "#ece2cf" },
  statsLabel: { color: "#9a8b72", fontSize: 13 },
  statsValue: { color: "#2f7d4f", fontSize: 17, fontWeight: "800", marginTop: 4 },
  consumedLink: { color: "#2f7d4f", fontSize: 13, fontWeight: "700", marginTop: 8 },
  sectionTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16, marginTop: 16, marginBottom: 4 },
  sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionActions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14 },
  addBtn: { backgroundColor: "#2f7d4f", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  addBtnText: { color: "#fff", fontSize: 12, fontWeight: "800" },
  menuBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  menuBtnText: { color: "#3d3327", fontSize: 15, fontWeight: "800" },
  sortBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  sortBtnText: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
  searchInput: { backgroundColor: "#fffdf8", color: "#3d3327", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, marginTop: 8 },
  empty: { color: "#9a8b72", marginTop: 8, marginBottom: 8 },
  emptyBox: { alignItems: "center", marginTop: 16 },
  emptyActions: { flexDirection: "row", gap: 8, marginTop: 4 },
  seeAllBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#d5e6d9", borderRadius: 16, paddingVertical: 9, alignItems: "center", marginBottom: 8 },
  seeAllText: { color: "#2f7d4f", fontSize: 13, fontWeight: "800" },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 10, paddingVertical: 10, backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", marginBottom: 8 },
  rowSelected: { borderColor: "#2f7d4f", borderWidth: 2, backgroundColor: "#eef7f0" },
  rowPressed: { backgroundColor: "#f3ead9" },
  selectCircle: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: "#d9c9a8", marginRight: 8, alignItems: "center", justifyContent: "center" },
  selectCircleOn: { backgroundColor: "#2f7d4f", borderColor: "#2f7d4f" },
  selectCheck: { color: "#fff", fontSize: 13, fontWeight: "900" },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb" },
  thumbFallback: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb", alignItems: "center", justifyContent: "center" },
  thumbEmoji: { fontSize: 18 },
  itemInfo: { flex: 1, marginHorizontal: 10 },
  itemRight: { alignItems: "flex-end", gap: 4 },
  rowTitle: { color: "#3d3327", fontSize: 15, fontWeight: "700" },
  rowSub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeRot: { backgroundColor: "#fbe3d8" },
  badgeGelb: { backgroundColor: "#f5e8c8" },
  badgeGruen: { backgroundColor: "#e3efe6" },
  badgeText: { fontSize: 10.5, fontWeight: "800" },
  badgeTextRot: { color: "#b3401e" },
  badgeTextGelb: { color: "#9c7a12" },
  badgeTextGruen: { color: "#2f7d4f" },
  consumeBtn: { backgroundColor: "#e3efe6", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 10 },
  consumeBtnText: { color: "#2f7d4f", fontSize: 11, fontWeight: "800" },
  rowBtns: { flexDirection: "row", gap: 6, alignItems: "center" },
  editBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 16, paddingVertical: 6, paddingHorizontal: 8 },
  editBtnText: { fontSize: 12 },
  cookBar: { flexDirection: "row", gap: 8, paddingVertical: 8 },
  cookBtn: { flex: 1, backgroundColor: "#2f7d4f", borderRadius: 20, paddingVertical: 12, alignItems: "center" },
  cookBtnText: { color: "#fff", fontWeight: "800", fontSize: 14 },
  cookClear: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 20, paddingHorizontal: 12, justifyContent: "center" },
  cookClearText: { color: "#9a8b72", fontWeight: "700" },
});
