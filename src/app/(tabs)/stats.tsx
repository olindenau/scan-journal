import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect } from "expo-router";
import { daysUntil } from "../../lib/dates";
import { loadScans, Scan } from "../../lib/storage";

const WEEK = 7 * 24 * 60 * 60 * 1000;

export default function StatsScreen() {
  const [scans, setScans] = useState<Scan[]>([]);

  useFocusEffect(
    useCallback(() => {
      loadScans().then(setScans);
    }, []),
  );

  const stats = useMemo(() => {
    const weekAgo = Date.now() - WEEK;
    const week = scans.filter((s) => s.timestamp >= weekAgo);
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of week) {
      const label = s.name ?? `#${s.code}`;
      const entry = counts.get(s.code) ?? { name: label, count: 0 };
      entry.count += 1;
      counts.set(s.code, entry);
    }
    const topWeek = [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const consumed = scans.filter((s) => s.consumedAt);
    const consumedThisWeek = consumed.filter((s) => (s.consumedAt ?? 0) >= weekAgo);
    const expiringSoon = scans.filter(
      (s) => !s.consumedAt && s.expiresAt !== undefined && daysUntil(s.expiresAt) <= 7
    );
    const recognized = scans.filter((s) => s.name).length;
    const rate = scans.length > 0 ? Math.round((recognized / scans.length) * 100) : null;
    return { weekCount: week.length, topWeek, consumed, consumedThisWeek, expiringSoon, rate };
  }, [scans]);

  return (
    <SafeAreaView style={styles.container} edges={["bottom", "left", "right"]}>
      <View style={styles.grid}>
        <View style={styles.card}>
          <Text style={styles.cardValue}>{stats.weekCount}</Text>
          <Text style={styles.cardLabel}>Scans diese Woche</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardValue}>{stats.consumedThisWeek.length}</Text>
          <Text style={styles.cardLabel}>verbraucht diese Woche</Text>
        </View>
        <View style={styles.card}>
          <Text style={[styles.cardValue, styles.alertValue]}>
            {stats.expiringSoon.length}
          </Text>
          <Text style={styles.cardLabel}>laufen ≤ 7 Tage ab</Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.cardValue}>
            {stats.rate === null ? "–" : `${stats.rate} %`}
          </Text>
          <Text style={styles.cardLabel}>Erkennungsrate gesamt</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Top 5 – letzte 7 Tage</Text>
      <View style={styles.card}>
        {stats.topWeek.length === 0 ? (
          <Text style={styles.empty}>Diese Woche noch keine Scans.</Text>
        ) : (
          stats.topWeek.map((t, i) => (
            <View key={t.name} style={styles.topRow}>
              <Text style={styles.rank}>{i + 1}.</Text>
              <Text style={styles.topName} numberOfLines={1}>
                {t.name}
              </Text>
              <Text style={styles.count}>{t.count}×</Text>
            </View>
          ))
        )}
      </View>
      {stats.consumed.length > 0 && (
        <Text style={styles.footNote}>
          Insgesamt {stats.consumed.length} Produkt{stats.consumed.length === 1 ? "" : "e"} verbraucht.
        </Text>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec", paddingHorizontal: 16 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginTop: 12 },
  card: { backgroundColor: "#fffdf8", borderRadius: 16, borderWidth: 1, borderColor: "#ece2cf", padding: 14, width: "47.5%", flexGrow: 1 },
  cardValue: { color: "#2f7d4f", fontSize: 24, fontWeight: "800" },
  alertValue: { color: "#b3401e" },
  cardLabel: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  sectionTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16, marginTop: 20, marginBottom: 6 },
  topRow: { flexDirection: "row", alignItems: "center", paddingVertical: 7 },
  rank: { color: "#9a8b72", width: 28 },
  topName: { color: "#3d3327", flex: 1 },
  count: { color: "#2f7d4f", fontWeight: "800" },
  empty: { color: "#9a8b72", marginTop: 8 },
  footNote: { color: "#9a8b72", fontSize: 12, marginTop: 16 },
});
