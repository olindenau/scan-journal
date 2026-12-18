import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SORT_OPTIONS, SortMode } from "../lib/sortOptions";

/**
 * Sortier-Menü als App-eigenes Dialog-Fenster.
 * Android.Alert kann nur 3 Buttons anzeigen — das Sortiermenü hat mehr
 * Einträge und bekommt deshalb dieses eigene Layout.
 */
export function SortPicker({
  visible,
  current,
  onSelect,
  onClose,
}: {
  visible: boolean;
  current: SortMode;
  onSelect: (mode: SortMode) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.card} onPress={() => {}}>
          <Text style={styles.title}>Sortieren</Text>
          {SORT_OPTIONS.map((o) => (
            <Pressable
              key={o.key}
              style={styles.option}
              onPress={() => {
                onSelect(o.key);
                onClose();
              }}
            >
              <Text style={styles.optionText}>
                {current === o.key ? "✓ " : ""}
                {o.label}
              </Text>
            </Pressable>
          ))}
          <Pressable style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Abbrechen</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    backgroundColor: "#fffdf8",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#ece2cf",
    padding: 16,
  },
  title: {
    color: "#3d3327",
    fontWeight: "800",
    fontSize: 16,
    marginBottom: 10,
  },
  option: { paddingVertical: 11 },
  optionText: { color: "#3d3327", fontSize: 15, fontWeight: "600" },
  cancel: { alignItems: "center", paddingVertical: 10, marginTop: 6 },
  cancelText: { color: "#9a8b72", fontSize: 14, fontWeight: "700" },
});
