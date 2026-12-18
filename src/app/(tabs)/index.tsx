import DateTimePicker from "@react-native-community/datetimepicker";
import { CameraView, useCameraPermissions } from "expo-camera";
import { Platform } from "react-native";
import React, { useCallback, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Button,
  FlatList,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { formatDate, addDays, daysUntil } from "../../lib/dates";
import { badgeInfo } from "../../lib/badge";
import { fetchProductInfo } from "../../lib/off";
import { RECIPE_QR_PREFIX, importRecipePayload } from "../../lib/recipeShare";
import { FALLBACK_DAYS, suggestShelfLifeDays } from "../../lib/shelflife";
import {
  loadScans,
  removeScan,
  updateScan,
  upsertScan,
  Scan,
} from "../../lib/storage";
import { scheduleMhdReminder } from "../../lib/reminders";

const SCAN_COOLDOWN_MS = 3000;

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scans, setScans] = useState<Scan[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const lastScan = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const loaded = useRef(false);
  // Modal-Zustand: welcher Scan wird gerade bearbeitet, was steht in den Feldern
  // Scan-Gate: nach jedem erkannten Code pausiert die Kamera,
  // der "Scannen"-Button aktiviert sie wieder (Schutz vor Doppelscans)
  const [paused, setPaused] = useState(false);
  const [editing, setEditing] = useState<Scan | null>(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState(new Date());
  const [editHasDate, setEditHasDate] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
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
      await scheduleMhdReminder(timestamp);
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
      setPaused(true);

      // Rezept-QR? Dann importieren statt als Produkt speichern.
      if (code.startsWith(RECIPE_QR_PREFIX)) {
        const res = await importRecipePayload(code);
        if (res && "recipe" in res) {
          setStatus(`${res.recipe.emoji} Rezept „${res.recipe.title}" importiert ✓`);
        } else if (res && "error" in res) {
          setStatus(res.error);
        }
        return;
      }

      const scan: Scan = { code, timestamp: now };
      setStatus(`#${code} gespeichert – Produkte werden gesucht …`);
      // Gleiche offene Produkte (gleicher Barcode) werden zu einem
      // Eintrag mit Zähler zusammengefasst statt als neue Zeile.
      const stored = await upsertScan(scan);
      setScans((prev) => [
        stored,
        ...prev.filter((s) => s.timestamp !== stored.timestamp),
      ].slice(0, 20));

      const info = await fetchProductInfo(code);
      const updated: Scan = info
        ? {
            ...stored,
            name: info.name,
            brand: info.brand,
            quantity: info.quantity,
            imageUrl: info.imageUrl,
            categories: info.categories,
            source: info.source,
          }
        : stored;
      setScans((prev) =>
        prev.map((s) => (s.timestamp === stored.timestamp ? updated : s))
      );
      await updateScan(stored.timestamp, {
        name: updated.name,
        brand: updated.brand,
        quantity: updated.quantity,
        imageUrl: updated.imageUrl,
        categories: updated.categories,
        source: updated.source,
      });

      setStatus(info?.name ? `${info.name} ✓` : `#${code} – Produkt unbekannt`);
      if (info) {
        const suggested = suggestShelfLifeDays(info.categories) ?? FALLBACK_DAYS;
        setPending({ ...updated, timestamp: stored.timestamp, suggestedDays: suggested });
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
    <SafeAreaView style={styles.container} edges={["top", "left", "right", "bottom"]}>
      {/* Eigene Kopfzeile wie im Design: Titel + grünes Vorrat-Badge */}
      <View style={styles.appHeader}>
        <Text style={styles.headerTitle}>Scan-Journal</Text>
        <View style={styles.headerPill}>
          <Text style={styles.headerPillText}>Vorrat</Text>
        </View>
      </View>

      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{
          barcodeTypes: ["ean13", "ean8", "code128", "code39", "upc_a", "upc_e", "qr"],
        }}
        onBarcodeScanned={
          paused ? undefined : ({ data }) => handleScan(data)
        }
      >
        <View style={styles.camFrame} />
        <View style={styles.overlay}>
          <Text style={styles.overlayText}>Barcode ins Rechteck halten</Text>
        </View>
      </CameraView>

      <View style={styles.statusRow}>
        <Text style={styles.statusText} numberOfLines={1}>
          {status ?? "Bereit zum Scannen"}
        </Text>
      </View>

      {paused && (
        <Pressable
          style={styles.resumeBtn}
          onPress={() => {
            setPaused(false);
            setStatus(null);
          }}
        >
          <Text style={styles.resumeBtnText}>📷 Scannen</Text>
        </Pressable>
      )}

      {pending && (
        <View style={styles.pendingBar}>
          <Text style={styles.pendingText} numberOfLines={1}>
            MHD {pending.name ? `– ${pending.name}` : ""}:{" "}
            {selectedDays === null
              ? "nichts gewählt"
              : formatDate(addDays(selectedDays))}
          </Text>
          {/* Ein einziger Button für das Datum — der Android-Dialog nimmt
              die Eingabe ab, keine Quick-Buttons mehr, die aus dem Screen
              hinauslaufen. */}
          <Pressable
            style={[styles.pendingBtn, styles.pendingBtnFull, selectedDays !== null && styles.pendingBtnActive]}
            onPress={() => setShowPicker(true)}
          >
            <Text style={selectedDays !== null ? styles.pendingBtnPrimaryText : styles.pendingBtnText}>
              {selectedDays === null
                ? "📅 MHD wählen"
                : `📅 ändern (${formatDate(addDays(selectedDays))})`}
            </Text>
          </Pressable>
          <View style={styles.pendingButtons}>
            <Pressable
              style={[styles.pendingBtn, styles.pendingBtnSpeichern, styles.pendingBtnFull, selectedDays === null && styles.pendingBtnDisabled]}
              disabled={selectedDays === null}
              onPress={() => setExpiry(pending.timestamp, selectedDays)}
            >
              <Text style={styles.pendingBtnSpeichernText}>Speichern</Text>
            </Pressable>
            <Pressable style={styles.pendingBtn} onPress={() => setPending(null)}>
              <Text style={styles.pendingBtnText}>Später</Text>
            </Pressable>
          </View>
          {showPicker && (
            <DateTimePicker
              value={selectedDays !== null ? new Date(addDays(selectedDays)) : new Date()}
              mode="date"
              display="default"
              themeVariant="light"
              onChange={(_, d) => {
                setShowPicker(false);
                if (d) {
                  const day = 24 * 60 * 60 * 1000;
                  const base = new Date();
                  base.setHours(0, 0, 0, 0);
                  const target = new Date(d);
                  target.setHours(0, 0, 0, 0);
                  setSelectedDays(
                    Math.round((target.getTime() - base.getTime()) / day)
                  );
                }
              }}
            />
          )}
        </View>
      )}

      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={scans}
        keyExtractor={(item) => String(item.timestamp)}
        ListEmptyComponent={
          <Text style={styles.empty}>Noch keine Scans – leg los!</Text>
        }
        renderItem={({ item }) => {
          const left = item.expiresAt ? daysUntil(item.expiresAt) : null;
          const badge = badgeInfo(left);
          return (
            <Pressable
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => {
                setEditing(item);
                setEditName(item.name ?? "");
                setEditDate(
                  item.expiresAt ? new Date(item.expiresAt) : new Date()
                );
                setEditHasDate(item.expiresAt !== undefined);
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
                    item.scansCount && item.scansCount > 1
                      ? `×${item.scansCount} gescannt`
                      : null,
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
                {!item.name && <Text style={styles.renameHint}>Name?</Text>}
              </View>
            </Pressable>
          );
        }}
      />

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
              Code #{editing?.code} · {editHasDate
                ? `MHD: ${editDate.toLocaleDateString("de-DE")}`
                : "kein MHD gesetzt"}
            </Text>
            <TextInput
              style={styles.modalInput}
              value={editName}
              onChangeText={setEditName}
              placeholder="Produktname, z. B. Hafermilch Barista"
              placeholderTextColor="#9a8b72"
            />
            {/* Das Rad ist hoch: scrollbar halten, damit Speichern erreichbar bleibt */}
            <ScrollView
              style={styles.pickerScroll}
              nestedScrollEnabled
            >
              {Platform.OS === "ios" ? (
                editHasDate ? (
                  <>
                    <DateTimePicker
                      value={editDate}
                      mode="date"
                      display="spinner"
                      themeVariant="light"
                      onChange={(_, d) => d && setEditDate(d)}
                    />
                    <Pressable onPress={() => setEditHasDate(false)}>
                      <Text style={styles.removeDateText}>MHD entfernen</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    style={styles.setDateBtn}
                    onPress={() => setEditHasDate(true)}
                  >
                    <Text style={styles.setDateBtnText}>MHD setzen</Text>
                  </Pressable>
                )
              ) : (
                // Android: Dialog öffnet sich beim Rendern, meldet via onChange, wird dann entladen
                <>
                  {showPicker && (
                    <DateTimePicker
                      value={editDate}
                      mode="date"
                      display="default"
              themeVariant="light"
                      onChange={(_, d) => {
                        setShowPicker(false);
                        if (d) {
                          setEditDate(d);
                          setEditHasDate(true);
                        }
                      }}
                    />
                  )}
                  {!showPicker && (
                    <Pressable
                      style={styles.setDateBtn}
                      onPress={() => setShowPicker(true)}
                    >
                      <Text style={styles.setDateBtnText}>
                        {editHasDate ? "MHD ändern" : "MHD setzen"}
                      </Text>
                    </Pressable>
                  )}
                  {editHasDate && !showPicker && (
                    <Pressable onPress={() => setEditHasDate(false)}>
                      <Text style={styles.removeDateText}>MHD entfernen</Text>
                    </Pressable>
                  )}
                </>
              )}
            </ScrollView>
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
    const expiresAt = editHasDate ? editDate.getTime() : undefined;
    await updateScan(editing.timestamp, { name, expiresAt });
    await scheduleMhdReminder(editing.timestamp);
    setEditing(null);
    setPending(null);
    refresh();
  }
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  appHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  headerTitle: { color: "#3d3327", fontSize: 21, fontWeight: "800" },
  headerPill: { backgroundColor: "#2f7d4f", borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginLeft: 10 },
  headerPillText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#faf5ec", gap: 16 },
  hint: { color: "#3d3327", textAlign: "center", fontSize: 15 },
  camera: { height: 260 },
  camFrame: { position: "absolute", top: 26, left: 58, right: 58, bottom: 52, borderWidth: 2, borderColor: "rgba(255,255,255,0.85)", borderRadius: 12 },
  overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "flex-end", padding: 24 },
  overlayText: { color: "#fff", backgroundColor: "rgba(61,51,39,0.7)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  statusRow: { paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#ece2cf", borderStyle: "dashed" },
  statusText: { color: "#2f7d4f", fontSize: 13 },
  resumeBtn: { marginHorizontal: 12, marginTop: 10, backgroundColor: "#2f7d4f", borderRadius: 22, paddingVertical: 13, alignItems: "center" },
  resumeBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  pendingBar: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#f0e6d2", borderBottomWidth: 1, borderBottomColor: "#d9c9a8", borderStyle: "dashed" },
  pendingText: { color: "#b35c2e", fontSize: 12, fontWeight: "700" },
  pendingButtons: { flexDirection: "row", gap: 8, marginTop: 8 },
  pendingBtnFull: { flex: 1, alignItems: "center", justifyContent: "center" },
  pendingBtn: { backgroundColor: "#fff", borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12, borderWidth: 1.5, borderColor: "#d5e6d9" },
  pendingBtnActive: { backgroundColor: "#2f7d4f", borderColor: "#2f7d4f" },
  pendingBtnSpeichern: { backgroundColor: "#b35c2e", borderColor: "#b35c2e" },
  pendingBtnDisabled: { opacity: 0.4 },
  pendingBtnText: { color: "#2f7d4f", fontSize: 13, fontWeight: "700" },
  pendingBtnPrimaryText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  pendingBtnSpeichernText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  list: { flex: 1 },
  listContent: { paddingTop: 8, paddingBottom: 8 },
  empty: { color: "#9a8b72", textAlign: "center", marginTop: 32 },
  row: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", marginHorizontal: 12, marginVertical: 4 },
  rowPressed: { backgroundColor: "#f3ead9" },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb" },
  thumbFallback: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#f3e3cb", alignItems: "center", justifyContent: "center" },
  thumbEmoji: { fontSize: 18 },
  itemInfo: { flex: 1, marginHorizontal: 10 },
  itemRight: { alignItems: "flex-end", gap: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeRot: { backgroundColor: "#fbe3d8" },
  badgeGelb: { backgroundColor: "#f5e8c8" },
  badgeGruen: { backgroundColor: "#e3efe6" },
  badgeText: { fontSize: 10.5, fontWeight: "800" },
  badgeTextRot: { color: "#b3401e" },
  badgeTextGelb: { color: "#9c7a12" },
  badgeTextGruen: { color: "#2f7d4f" },
  rowTitle: { color: "#3d3327", fontSize: 15, fontWeight: "700" },
  rowSub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  renameHint: { color: "#2f7d4f", fontSize: 12, fontWeight: "800" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(61,51,39,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  modalCard: { width: "100%", maxWidth: 400, backgroundColor: "#fffdf8", borderRadius: 20, padding: 20 },
  modalTitle: { color: "#3d3327", fontSize: 17, fontWeight: "800" },
  modalSub: { color: "#9a8b72", fontSize: 12, marginTop: 4 },
  modalInput: { backgroundColor: "#f5f0e6", color: "#3d3327", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginTop: 12, fontSize: 15 },
  pickerScroll: { flexGrow: 0, maxHeight: 300 },
  modalButtons: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 16 },
  modalBtn: { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 20 },
  modalBtnPrimary: { backgroundColor: "#b35c2e" },
  modalBtnText: { color: "#9a8b72", fontWeight: "700" },
  modalBtnPrimaryText: { color: "#fff", fontWeight: "800" },
  removeDateText: { color: "#b3401e", textAlign: "center", fontSize: 13, fontWeight: "700", marginTop: 6 },
  setDateBtn: { backgroundColor: "#e3efe6", borderRadius: 20, paddingVertical: 12, alignItems: "center", marginTop: 14 },
  setDateBtnText: { color: "#2f7d4f", fontWeight: "800", fontSize: 14 },
});
