import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Recipe } from "../../data/recipes";
import { checkIngredients, findRecipes, RecipeMatch } from "../../lib/cook";
import {
  deleteUserRecipe,
  loadLibrary,
  loadUserRecipes,
} from "../../lib/userRecipes";
import {
  exportRezepte,
  importRezepte,
} from "../../lib/backup";
import { loadScans, Scan } from "../../lib/storage";
import { loadSettings } from "../../lib/settings";

export default function RecipesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ids?: string }>();
  const [scans, setScans] = useState<Scan[]>([]);
  const [library, setLibrary] = useState<Recipe[]>([]);
  const [userIds, setUserIds] = useState<Set<string>>(new Set());
  const [myName, setMyName] = useState<string | undefined>(undefined);
  const [query, setQuery] = useState("");

  const refresh = useCallback(() => {
    Promise.all([loadScans(), loadLibrary(), loadUserRecipes(), loadSettings()]).then(
      ([s, lib, user, settings]) => {
        setScans(s);
        setLibrary(lib);
        setUserIds(new Set(user.map((u) => u.id)));
        setMyName(settings.name);
      }
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const selected = useMemo(() => {
    const ids = (params.ids ?? "")
      .split(",")
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    return scans.filter((s) => ids.includes(s.timestamp) && !s.consumedAt);
  }, [scans, params.ids]);

  const matches = useMemo(() => findRecipes(selected, library), [selected, library]);

  // Rezept-Suche: Titel und Zutaten durchsuchen
  const filteredLibrary = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return library;
    return library.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.ingredients.some(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            g.keywords.some((k) => k.includes(q))
        )
    );
  }, [library, query]);

  // Rezepte exportieren/importieren — Bilder sind gerätespezifisch
  // und werden bewusst nicht mit übertragen.
  const doExportRezepte = async () => {
    try {
      await exportRezepte(library);
    } catch (e) {
      if (e instanceof Error && e.message === "abgebrochen") return;
      Alert.alert(
        "Fehler",
        "Der Export konnte nicht erstellt werden. Bitte noch einmal versuchen."
      );
    }
  };

  const doImportRezepte = () => {
    Alert.alert(
      "Rezepte importieren",
      "Rezepte aus einer Export-Datei werden ergänzt — Rezepte mit gleicher Kennung werden durch die importierte Version ersetzt.\n\nHinweis: Bilder werden nicht mit importiert.",
      [
        { text: "Abbrechen", style: "cancel" },
        {
          text: "Datei wählen",
          onPress: async () => {
            try {
              const res = await importRezepte();
              refresh();
              Alert.alert(
                "Import abgeschlossen",
                `${res.imported} Rezept${res.imported === 1 ? "" : "e"} importiert.`
              );
            } catch (e) {
              if (e instanceof Error && e.message === "abgebrochen") return;
              Alert.alert(
                "Import nicht möglich",
                e instanceof Error && e.message
                  ? e.message
                  : "Die Datei konnte nicht gelesen werden."
              );
            }
          },
        },
      ]
    );
  };

  const askBackupMenu = () => {
    Alert.alert("Rezepte", undefined, [
      { text: "📤 Rezepte exportieren", onPress: doExportRezepte },
      { text: "📥 Rezepte importieren", onPress: doImportRezepte },
      { text: "Abbrechen", style: "cancel" as const },
    ]);
  };

  // Verfügbarkeit gegen den GESAMTEN Bestand (unabhängig von der Koch-Auswahl)
  const availability = useMemo(() => {
    const openScans = scans.filter((s) => !s.consumedAt);
    const map = new Map<string, { owned: number; total: number }>();
    for (const r of library) {
      const { owned } = checkIngredients(r, openScans);
      map.set(r.id, { owned: owned.length, total: r.ingredients.length });
    }
    return map;
  }, [library, scans]);

  return (
    <SafeAreaView
      style={styles.container}
      edges={["bottom", "left", "right"]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          {selected.length > 0
            ? `Ausgewählt: ${selected.length} Produkt${selected.length === 1 ? "" : "e"} — passende Rezepte nach Machbarkeit sortiert.`
            : "Tipp: Im Bestand Produkte antippen und „Rezepte finden“ — dann stehen hier die passenden Rezepte oben."}
        </Text>

        {selected.length > 0 && matches.length === 0 && (
          <Text style={styles.empty}>
            Keine passenden Rezepte gefunden — mehr Produkte ausprobieren oder
            unten eigene anlegen!
          </Text>
        )}

        {matches.map((m) => (
          <MatchCard
            key={m.recipe.id}
            match={m}
            onPress={() =>
              router.push({
                pathname: "/recipe-detail",
                params: { id: m.recipe.id },
              })
            }
          />
        ))}

        <View style={styles.libHead}>
          <Text style={styles.libTitle}>Alle Rezepte ({filteredLibrary.length})</Text>
          <View style={styles.libHeadActions}>
            <Pressable
              style={styles.menuBtn}
              onPress={() => router.push("/recipe-scan")}
            >
              <Text style={styles.menuBtnText}>📸</Text>
            </Pressable>
            <Pressable
              style={styles.menuBtn}
              onPress={askBackupMenu}
            >
              <Text style={styles.menuBtnText}>⋯</Text>
            </Pressable>
            <Pressable
              style={styles.createBtn}
              onPress={() => router.push("/recipe-form")}
            >
              <Text style={styles.createBtnText}>＋ Eigenes</Text>
            </Pressable>
          </View>
        </View>
        {library.length > 5 && (
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="🔍 Rezepte durchsuchen (Titel, Zutat …)"
            placeholderTextColor="#9a8b72"
            autoCorrect={false}
          />
        )}
        <Text style={styles.libHint}>
          Antippen öffnet die Rezeptansicht — dort teilen (QR), bearbeiten oder
          löschen. Rezept-QRs einfach im Haupt-Scanner scannen, um sie zu
          importieren.
        </Text>

        {filteredLibrary.map((r) => {
          const isUser = userIds.has(r.id);
          return (
            <View key={r.id} style={styles.libRow}>
              <Pressable
                style={{ flex: 1, flexDirection: "row", alignItems: "center" }}
                onPress={() =>
                  router.push({
                    pathname: "/recipe-detail",
                    params: { id: r.id },
                  })
                }
              >
                {r.imageUrl ? (
                  <Image source={{ uri: r.imageUrl }} style={styles.libThumb} />
                ) : (
                  <Text style={styles.libEmoji}>{r.emoji}</Text>
                )}
                <View style={{ flex: 1 }}>
                  <Text style={styles.libName} numberOfLines={1}>
                    {r.title}
                  </Text>
                  <Text style={styles.libSub}>
                    {r.timeMin} Min · {r.ingredients.length} Zutaten
                    {(() => {
                      // Fremde Rezepte zeigen den Urheber, eigene meinen Namen
                      // (oder "eigen", solange kein Name hinterlegt ist)
                      if (r.owner && r.owner !== myName)
                        return ` · von ${r.owner}`;
                      if (isUser) return myName ? ` · von ${myName}` : " · eigen";
                      return "";
                    })()}
                  </Text>
                  {(() => {
                    const av = availability.get(r.id);
                    if (!av) return null;
                    const all = av.owned === av.total;
                    return (
                      <Text
                        style={[
                          styles.libAvail,
                          all ? styles.libAvailAll : av.owned > 0 ? styles.libAvailSome : null,
                        ]}
                      >
                        {av.owned}/{av.total} Zutaten im Bestand
                        {all ? " ✓" : ""}
                      </Text>
                    );
                  })()}
                </View>
              </Pressable>
              <Pressable
                style={styles.libBtn}
                onPress={() =>
                  router.push({
                    pathname: "/recipe-detail",
                    params: { id: r.id },
                  })
                }
              >
                <Text style={styles.libBtnText}>Ansehen</Text>
              </Pressable>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

function MatchCard({ match, onPress }: { match: RecipeMatch; onPress: () => void }) {
  const r = match.recipe;
  const cookable = match.portions > 0;
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <View style={styles.cardHead}>
        {r.imageUrl ? (
          <Image source={{ uri: r.imageUrl }} style={styles.thumb} />
        ) : (
          <Text style={styles.emoji}>{r.emoji}</Text>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{r.title}</Text>
          <Text style={styles.sub}>
            {r.timeMin} Min · {match.owned.length}/{r.ingredients.length} Zutaten
            da
          </Text>
        </View>
        <View
          style={[
            styles.portionBadge,
            cookable ? styles.portionOk : styles.portionSoon,
          ]}
        >
          <Text
            style={[
              styles.portionText,
              cookable ? styles.portionTextOk : styles.portionTextSoon,
            ]}
          >
            {cookable ? `${match.portions} Port.` : "fast!"}
          </Text>
        </View>
      </View>
      <Text style={styles.hintText}>
        Tippen für Rezeptansicht{cookable ? "" : " und Zutaten-Check"} →
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 32 },
  intro: { color: "#9a8b72", fontSize: 13, marginBottom: 12, lineHeight: 18 },
  empty: { color: "#9a8b72", fontSize: 14, textAlign: "center", marginTop: 8, marginBottom: 12, lineHeight: 20 },
  card: { backgroundColor: "#fffdf8", borderRadius: 16, borderWidth: 1, borderColor: "#ece2cf", padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: "row", alignItems: "center" },
  emoji: { fontSize: 26, marginRight: 10 },
  thumb: { width: 40, height: 40, borderRadius: 10, marginRight: 10, backgroundColor: "#f3e3cb" },
  title: { color: "#3d3327", fontSize: 16, fontWeight: "800" },
  sub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  portionBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  portionOk: { backgroundColor: "#e3efe6" },
  portionSoon: { backgroundColor: "#f5e8c8" },
  portionText: { fontSize: 12, fontWeight: "800" },
  portionTextOk: { color: "#2f7d4f" },
  portionTextSoon: { color: "#9c7a12" },
  hintText: { color: "#2f7d4f", fontSize: 12, fontWeight: "700", marginTop: 8 },
  libHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20 },
  libTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16 },
  createBtn: { backgroundColor: "#2f7d4f", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  createBtnText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  libHeadActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  menuBtn: { backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 5 },
  menuBtnText: { color: "#3d3327", fontSize: 16, fontWeight: "800" },
  libHint: { color: "#9a8b72", fontSize: 12, marginVertical: 8, lineHeight: 17 },
  searchInput: { backgroundColor: "#fffdf8", color: "#3d3327", borderRadius: 12, borderWidth: 1, borderColor: "#ece2cf", paddingHorizontal: 12, paddingVertical: 9, fontSize: 14, marginBottom: 8 },
  libRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", padding: 10, marginBottom: 8 },
  libEmoji: { fontSize: 20, marginRight: 8 },
  libThumb: { width: 36, height: 36, borderRadius: 8, marginRight: 8, backgroundColor: "#f3e3cb" },
  libName: { color: "#3d3327", fontSize: 14, fontWeight: "700" },
  libSub: { color: "#9a8b72", fontSize: 11, marginTop: 1 },
  libAvail: { fontSize: 11, fontWeight: "700", marginTop: 2, color: "#9a8b72" },
  libAvailAll: { color: "#2f7d4f" },
  libAvailSome: { color: "#9c7a12" },
  libBtn: { backgroundColor: "#e3efe6", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, marginLeft: 6 },
  libBtnText: { color: "#2f7d4f", fontWeight: "800", fontSize: 12 },
});
