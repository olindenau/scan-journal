import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Button,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatDate, addDays, daysUntil } from "../lib/dates";
import { fetchProductInfo } from "../lib/off";
import { FALLBACK_DAYS, suggestShelfLifeDays } from "../lib/shelflife";
import {
  appendScan,
  loadScans,
  persistScans,
  removeScan,
  updateScan,
  Scan,
} from "../lib/storage";

const SCAN_COOLDOWN_MS = 3000;

export default function ScannerScreen() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scans, setScans] = useState<Scan[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const lastScan = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const loaded = useRef(false);
  // Modal-Zustand: welcher Scan wird gerade bearbeitet, was steht in den Feldern
  const [editing, setEditing] = useState<Scan | null>(null);
  const [editName, setEditName] = useState("");
  const [editExpiry, setEditExpiry] = useState("");
  // MHD-Quick-Bar: der zuletzt gescannte Eintrag wartet auf ein Datum.
  // Auswahl first, Schreiben nur auf Speichern — so kann man +1 M mehrfach drücken.
  const [pending, setPending] = useState<(Scan & { suggestedDays: number }) | null>(null);
  const [selectedDays, setSelectedDays] = useState<number | null>(null);

  const refresh = useCallback(() => {
    loadScans().then((s) => setScans(s.slice(0, 20)));
  }, []);

  React.useEffect(() => {
    if (!loaded.current) {
      loaded.current = true;
      refresh();
    }
  }, [refresh]);

  const setExpiry = useCallback(
    async (timestamp: number, days: number | null) => {
      await updateScan(timestamp, {
        expiresAt: days === null ? undefined : addDays(days),
      });
      setPending(null);
      refresh();
    },
    [refresh]
  );

  const handleScan = useCallback(
    async (code: string) => {
      const now = Date.now();
      if (
        code === lastScan.current.code &&
        now - lastScan.current.at < SCAN_COOLDOWN_MS
      ) {
        return; // gleicher Code kurz hintereinander → ignorieren
      }
      lastScan.current = { code, at: now };

      const scan: Scan = { code, timestamp: now };
      setStatus(`#${code} gespeichert – Produkte werden gesucht …`);
      setScans((prev) => [scan, ...prev].slice(0, 20));
      await appendScan(scan);

      const info = await fetchProductInfo(code);
      const updated: Scan = info
        ? {
            ...scan,
            name: info.name,
            brand: info.brand,
            quantity: info.quantity,
            imageUrl: info.imageUrl,
            categories: info.categories,
            source: info.source,
          }
        : scan;
      setScans((prev) =>
        prev.map((s) => (s.timestamp === scan.timestamp ? updated : s))
      );
      // In den Speicher zurückschreiben, damit Name/Bild erhalten bleiben
      const all = await loadScans();
      const nextAll = all.map((s) =>
        s.timestamp === scan.timestamp ? updated : s
      );
      await persistScans(nextAll);

      setStatus(info?.name ? `${info.name} ✓` : `#${code} – Produkt unbekannt`);
      if (info) {
        const suggested = suggestShelfLifeDays(info.categories) ?? FALLBACK_DAYS;
        setPending({ ...updated, suggestedDays: suggested });
        setSelectedDays(null);
      }
    },
    []
  );

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator />
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.hint}>
          Scan-Journal braucht Zugriff auf die Kamera, um Barcodes zu scannen.
        </Text>
        <Button title="Kamera erlauben" onPress={requestPermission} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "code128", "code39", "upc_a", "upc_e"],
        }}
        onBarcodeScanned={({ data }) => handleScan(data)}
      >
        <View style={styles.overlay}>
          <Text style={styles.overlayText}>Barcode ins Rechteck halten</Text>
        </View>
      </CameraView>

      <View style={styles.statusRow}>
        <Text style={styles.statusText} numberOfLines={1}>
          {status ?? "Bereit zum Scannen"}
        </Text>
      </View>

      {pending && (
        <View style={styles.pendingBar}>
          <Text style={styles.pendingText} numberOfLines={1}>
            MHD {pending.name ? `– ${pending.name}` : ""}:{" "}
            {selectedDays === null
              ? "nichts gewählt"
              : `${formatDate(addDays(selectedDays))} (+${Math.round(selectedDays / 30)} Monate)`}
          </Text>
          <View style={styles.pendingButtons}>
            <Pressable
              style={styles.pendingBtn}
              onPress={() => setSelectedDays((d) => Math.max((d ?? 0) - 30, 0))}
            >
              <Text style={styles.pendingBtnText}>−1 M</Text>
            </Pressable>
            <Pressable
              style={[styles.pendingBtn, selectedDays !== null && styles.pendingBtnActive]}
              onPress={() => setSelectedDays((d) => (d ?? 0) + 30)}
            >
              <Text style={styles.pendingBtnText}>+1 M</Text>
            </Pressable>
            <Pressable
              style={styles.pendingBtn}
              onPress={() => setSelectedDays(pending.suggestedDays)}
            >
              <Text style={styles.pendingBtnText}>+{pending.suggestedDays} T</Text>
            </Pressable>
            <Pressable
              style={[styles.pendingBtn, styles.pendingBtnPrimary, selectedDays === null && styles.pendingBtnDisabled]}
              disabled={selectedDays === null}
              onPress={() => setExpiry(pending.timestamp, selectedDays)}
            >
              <Text style={styles.pendingBtnPrimaryText}>Speichern</Text>
            </Pressable>
            <Pressable style={styles.pendingBtn} onPress={() => setPending(null)}>
              <Text style={styles.pendingBtnText}>Später</Text>
            </Pressable>
          </View>
        </View>
      )}

      <FlatList
        style={styles.list}
        data={scans}
        keyExtractor={(item) => String(item.timestamp)}
        ListEmptyComponent={
          <Text style={styles.empty}>Noch keine Scans – leg los!</Text>
        }
        renderItem={({ item }) => {
          const left = item.expiresAt ? daysUntil(item.expiresAt) : null;
          const urgent = left !== null && left <= 3;
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => {
                setEditing(item);
                setEditName(item.name ?? "");
                setEditExpiry(
                  item.expiresAt
                    ? new Date(item.expiresAt).toISOString().slice(0, 10)
                    : ""
                );
              }}
              onLongPress={() =>
                Alert.alert("Scan löschen?", item.name ?? `#${item.code}`, [
                  { text: "Abbrechen", style: "cancel" },
                  {
                    text: "Löschen",
                    style: "destructive",
                    onPress: async () => {
                      await removeScan(item.timestamp);
                      refresh();
                    },
                  },
                ])
              }
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.name ?? `Unbekanntes Produkt #${item.code}`}
                </Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {[
                    item.brand,
                    item.quantity,
                    `#${item.code}`,
                    new Date(item.timestamp).toLocaleDateString("de-DE"),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                {item.expiresAt !== undefined && (
                  <Text
                    style={[styles.rowExpiry, urgent && styles.rowExpiryUrgent]}
                  >
                    MHD: {formatDate(item.expiresAt)}
                    {left !== null &&
                      (left < 0
                        ? " (überfällig!)"
                        : left <= 3
                          ? ` (in ${left} Tg.)`
                          : "")}
                  </Text>
                )}
              </View>
              {!item.name && <Text style={styles.renameHint}>Name?</Text>}
            </Pressable>
          );
        }}
      />

      <Pressable style={styles.journalButton} onPress={() => router.push("/journal")}>
        <Text style={styles.journalButtonText}>Journal & Bestand öffnen</Text>
      </Pressable>

      {/* Bearbeiten-Modal: tippen auf eine Zeile öffnet es */}
      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setEditing(null)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>Produkt bearbeiten</Text>
            <Text style={styles.modalSub}>
              Code #{editing?.code} — Felder leer lassen zum Entfernen
            </Text>
            <TextInput
              style={styles.modalInput}
              value={editName}
              onChangeText={setEditName}
              placeholder="Produktname, z. B. Hafermilch Barista"
              placeholderTextColor="#666"
            />
            <TextInput
              style={styles.modalInput}
              value={editExpiry}
              onChangeText={setEditExpiry}
              placeholder="MHD als JJJJ-MM-TT, z. B. 2026-02-14"
              placeholderTextColor="#666"
            />
            <View style={styles.modalButtons}>
              <Pressable style={styles.modalBtn} onPress={() => setEditing(null)}>
                <Text style={styles.modalBtnText}>Abbrechen</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, styles.modalBtnPrimary]}
                onPress={() => saveEdit()}
              >
                <Text style={styles.modalBtnPrimaryText}>Speichern</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );

  async function saveEdit() {
    if (!editing) return;
    const name = editName.trim() || undefined;
    // Datum parsen: nur gültige JJJJ-MM-TT-Eingaben werden übernommen
    let expiresAt: number | undefined;
    if (/^\d{4}-\d{2}-\d{2}$/.test(editExpiry.trim())) {
      const parsed = new Date(`${editExpiry.trim()}T12:00:00`);
      if (!Number.isNaN(parsed.getTime())) expiresAt = parsed.getTime();
    }
    await updateScan(editing.timestamp, { name, expiresAt });
    setEditing(null);
    setPending(null);
    refresh();
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#101014" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#101014", gap: 16 },
  hint: { color: "#d0d0d6", textAlign: "center", fontSize: 15 },
  camera: { flex: 2 },
  overlay: { flex: 1, alignItems: "center", justifyContent: "flex-end", padding: 24 },
  overlayText: { color: "#fff", backgroundColor: "rgba(0,0,0,0.55)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  statusRow: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2a2a30" },
  statusText: { color: "#9fe8a9", fontSize: 13 },
  pendingBar: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#16233a", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#2a2a30" },
  pendingText: { color: "#cfe3ff", fontSize: 12, fontWeight: "600" },
  pendingButtons: { flexDirection: "row", gap: 8, marginTop: 8 },
  pendingBtn: { backgroundColor: "#24334f", borderRadius: 8, paddingVertical: 8, paddingHorizontal: 12 },
  pendingBtnActive: { backgroundColor: "#2c4a7c" },
  pendingBtnPrimary: { backgroundColor: "#3b82f6" },
  pendingBtnDisabled: { opacity: 0.4 },
  pendingBtnText: { color: "#cfe3ff", fontSize: 13, fontWeight: "600" },
  pendingBtnPrimaryText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  list: { flex: 1 },
  empty: { color: "#777", textAlign: "center", marginTop: 32 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#222228" },
  rowPressed: { backgroundColor: "#1c1c22" },
  rowTitle: { color: "#f0f0f2", fontSize: 15, fontWeight: "600" },
  rowSub: { color: "#8a8a92", fontSize: 12, marginTop: 2 },
  rowExpiry: { color: "#e0c36a", fontSize: 12, marginTop: 2, fontWeight: "600" },
  rowExpiryUrgent: { color: "#ff6b6b" },
  renameHint: { color: "#3b82f6", fontSize: 12, fontWeight: "700", marginLeft: 8 },
  journalButton: { margin: 12, marginBottom: 4, backgroundColor: "#3b82f6", borderRadius: 10, paddingVertical: 14, alignItems: "center" },
  journalButtonText: { color: "#fff", fontWeight: "700" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 24 },
  modalCard: { width: "100%", maxWidth: 400, backgroundColor: "#1c1c22", borderRadius: 14, padding: 20 },
  modalTitle: { color: "#f0f0f2", fontSize: 17, fontWeight: "700" },
  modalSub: { color: "#8a8a92", fontSize: 12, marginTop: 4 },
  modalInput: { backgroundColor: "#101014", color: "#f0f0f2", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12, fontSize: 15 },
  modalButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
  modalBtnPrimary: { backgroundColor: "#3b82f6" },
  modalBtnText: { color: "#8a8a92", fontWeight: "600" },
  modalBtnPrimaryText: { color: "#fff", fontWeight: "700" },
});
