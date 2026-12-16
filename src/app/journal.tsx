import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { daysUntil, formatDate } from "../lib/dates";
import { clearScans, loadScans, updateScan, Scan } from "../lib/storage";

const SOON_DAYS = 7;

export default function JournalScreen() {
  const [scans, setScans] = useState<Scan[]>([]);

  const refresh = React.useCallback(() => {
    loadScans().then(setScans);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Abgeleitete Sichten — Bestand wird nie gespeichert, nur berechnet:
  const view = useMemo(() => {
    const open = scans.filter((s) => !s.consumedAt);
    const consumed = scans.filter((s) => s.consumedAt);
    const soon = open
      .filter((s) => s.expiresAt !== undefined && daysUntil(s.expiresAt) <= SOON_DAYS)
      .sort((a, b) => (a.expiresAt ?? 0) - (b.expiresAt ?? 0));
    const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of scans) {
      if (s.timestamp < weekAgo) continue;
      const label = s.name ?? `#${s.code}`;
      const entry = counts.get(s.code) ?? { name: label, count: 0 };
      entry.count += 1;
      counts.set(s.code, entry);
    }
    const topWeek = [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const recognized = scans.filter((s) => s.name).length;
    const rate = scans.length > 0 ? Math.round((recognized / scans.length) * 100) : null;
    return { open, consumed, soon, topWeek, rate };
  }, [scans]);

  const markConsumed = (scan: Scan) => updateScan(scan.timestamp, { consumedAt: Date.now() }).then(refresh);

  const renderOpenItem = (item: Scan) => {
    const left = item.expiresAt ? daysUntil(item.expiresAt) : null;
    const urgent = left !== null && left <= 3;
    const showBadge = left !== null && left <= 7;
    return (
      <Pressable
        key={String(item.timestamp)}
        style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
        onLongPress={() =>
          Alert.alert("Scan löschen?", item.name ?? `#${item.code}`, [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Löschen",
              style: "destructive",
              onPress: async () => {
                const { removeScan } = await import("../lib/storage");
                await removeScan(item.timestamp);
                refresh();
              },
            },
          ])
        }
      >
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
        ) : (
          <View style={styles.thumbFallback}>
            <Text style={styles.thumbEmoji}>📦</Text>
          </View>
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
              `gescannt ${new Date(item.timestamp).toLocaleDateString("de-DE")}`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        <View style={styles.itemRight}>
          {showBadge && (
            <View style={[styles.badge, urgent ? styles.badgeRot : styles.badgeGelb]}>
              <Text
                style={[
                  styles.badgeText,
                  urgent ? styles.badgeTextRot : styles.badgeTextGelb,
                ]}
              >
                {left < 0 ? "überfällig!" : `in ${left} Tg.`}
              </Text>
            </View>
          )}
          <Pressable
            style={styles.consumeBtn}
            onPress={() => markConsumed(item)}
          >
            <Text style={styles.consumeBtnText}>Verbraucht</Text>
          </Pressable>
        </View>
      </Pressable>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <View style={styles.statsCard}>
        <Text style={styles.statsLabel}>
          Bestand: {view.open.length} offen · {view.consumed.length} verbraucht
        </Text>
        <Text style={styles.statsValue}>
          {view.rate === null
            ? "Noch keine Scans"
            : `Erkennungsrate: ${view.rate} %`}
        </Text>
      </View>

      {view.soon.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>
            Läuft bald ab ({view.soon.length})
          </Text>
          {view.soon.map((s) => renderOpenItem(s))}
        </>
      )}

      <Text style={styles.sectionTitle}>Bestand ({view.open.length})</Text>
      <FlatList
        data={view.open}
        keyExtractor={(item) => String(item.timestamp)}
        ListEmptyComponent={
          <Text style={styles.empty}>
            Bestand leer – scanne etwas, oder alles ist verbraucht. 🎉
          </Text>
        }
        renderItem={({ item }) => renderOpenItem(item)}
      />

      <Text style={styles.sectionTitle}>Top 5 – letzte 7 Tage</Text>
      {view.topWeek.length === 0 ? (
        <Text style={styles.empty}>Diese Woche noch keine Scans.</Text>
      ) : (
        view.topWeek.map((t, i) => (
          <View key={t.name} style={styles.topRow}>
            <Text style={styles.rank}>{i + 1}.</Text>
            <Text style={styles.topName} numberOfLines={1}>
              {t.name}
            </Text>
            <Text style={styles.count}>{t.count}×</Text>
          </View>
        ))
      )}

      <Button
        title="Journal löschen"
        color="#b35c2e"
        onPress={() =>
          Alert.alert("Journal löschen?", "Alle Scans werden entfernt.", [
            { text: "Abbrechen", style: "cancel" },
            {
              text: "Löschen",
              style: "destructive",
              onPress: async () => {
                await clearScans();
                refresh();
              },
            },
          ])
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec", paddingHorizontal: 16 },
  statsCard: { backgroundColor: "#fffdf8", borderRadius: 16, padding: 14, marginTop: 8, borderWidth: 1, borderColor: "#ece2cf" },
  statsLabel: { color: "#9a8b72", fontSize: 13 },
  statsValue: { color: "#2f7d4f", fontSize: 17, fontWeight: "800", marginTop: 4 },
  sectionTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16, marginTop: 16, marginBottom: 4 },
  topRow: { flexDirection: "row", alignItems: "center", paddingVertical: 6 },
  rank: { color: "#9a8b72", width: 28 },
  topName: { color: "#3d3327", flex: 1 },
  count: { color: "#2f7d4f", fontWeight: "800" },
  empty: { color: "#9a8b72", marginTop: 8, marginBottom: 8 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", marginBottom: 8 },
  rowPressed: { backgroundColor: "#f3ead9" },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb" },
  thumbFallback: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb", alignItems: "center", justifyContent: "center" },
  thumbEmoji: { fontSize: 18 },
  itemInfo: { flex: 1, marginHorizontal: 10 },
  itemRight: { alignItems: "flex-end", gap: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeRot: { backgroundColor: "#fbe3d8" },
  badgeGelb: { backgroundColor: "#f5e8c8" },
  badgeText: { fontSize: 10.5, fontWeight: "800" },
  badgeTextRot: { color: "#b3401e" },
  badgeTextGelb: { color: "#9c7a12" },
  rowTitle: { color: "#3d3327", fontSize: 15, fontWeight: "700" },
  rowSub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  consumeBtn: { marginLeft: 8, backgroundColor: "#e3efe6", borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12 },
  consumeBtnText: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
});
