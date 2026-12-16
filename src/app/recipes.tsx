import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import QRCode from "react-native-qrcode-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { Recipe, recipes as builtinRecipes } from "../data/recipes";
import { findRecipes, shoppingList, RecipeMatch } from "../lib/cook";
import { recipeToQrPayload } from "../lib/recipeShare";
import {
  deleteUserRecipe,
  loadUserRecipes,
} from "../lib/userRecipes";
import { loadScans, Scan } from "../lib/storage";

export default function RecipesScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ids?: string }>();
  const [scans, setScans] = useState<Scan[]>([]);
  const [userRecipes, setUserRecipes] = useState<Recipe[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [shareRecipe, setShareRecipe] = useState<Recipe | null>(null);

  useEffect(() => {
    loadScans().then(setScans);
    loadUserRecipes().then(setUserRecipes);
  }, []);

  const library = useMemo(
    () => [...userRecipes, ...builtinRecipes],
    [userRecipes]
  );

  const selected = useMemo(() => {
    const ids = (params.ids ?? "")
      .split(",")
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    return scans.filter((s) => ids.includes(s.timestamp) && !s.consumedAt);
  }, [scans, params.ids]);

  const matches = useMemo(() => findRecipes(selected, library), [selected, library]);

  return (
    <SafeAreaView
      style={styles.container}
      edges={["bottom", "left", "right"]}
    >
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Ausgewählt: {selected.length} Produkt{selected.length === 1 ? "" : "e"} —
          passende Rezepte nach Machbarkeit sortiert.
        </Text>

        {selected.length === 0 && (
          <Text style={styles.empty}>
            Keine Produkte gewählt. Wähle im Bestand Produkte aus und tippe auf
            „Rezepte finden".
          </Text>
        )}

        {matches.length === 0 && selected.length > 0 && (
          <Text style={styles.empty}>
            Keine passenden Rezepte gefunden — mehr Produkte ausprobieren oder
            unten eigene anlegen!
          </Text>
        )}

        {matches.map((m) => (
          <RecipeCard
            key={m.recipe.id}
            match={m}
            expanded={expandedId === m.recipe.id}
            onToggle={() =>
              setExpandedId((id) => (id === m.recipe.id ? null : m.recipe.id))
            }
          />
        ))}

        <View style={styles.libHead}>
          <Text style={styles.libTitle}>
            Alle Rezepte ({library.length})
          </Text>
          <Pressable
            style={styles.createBtn}
            onPress={() => router.push("/recipe-form")}
          >
            <Text style={styles.createBtnText}>＋ Eigenes</Text>
          </Pressable>
        </View>
        <Text style={styles.libHint}>
          QR zeigen = teilen · Rezept-QR einfach im Haupt-Scanner scannen, um es
          zu importieren.
        </Text>

        {library.map((r) => {
          const isUser = userRecipes.some((u) => u.id === r.id);
          return (
            <View key={r.id} style={styles.libRow}>
              <Text style={styles.libEmoji}>{r.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.libName} numberOfLines={1}>
                  {r.title}
                </Text>
                <Text style={styles.libSub}>
                  {r.timeMin} Min · {r.ingredients.length} Zutaten
                  {isUser ? " · eigen" : ""}
                </Text>
              </View>
              <Pressable
                style={styles.libBtn}
                onPress={() => setShareRecipe(r)}
              >
                <Text style={styles.libBtnText}>QR</Text>
              </Pressable>
              {isUser && (
                <>
                  <Pressable
                    style={styles.libBtn}
                    onPress={() =>
                      router.push({
                        pathname: "/recipe-form",
                        params: { id: r.id },
                      })
                    }
                  >
                    <Text style={styles.libBtnText}>✎</Text>
                  </Pressable>
                  <Pressable
                    style={styles.libBtn}
                    onPress={() =>
                      Alert.alert("Rezept löschen?", r.title, [
                        { text: "Abbrechen", style: "cancel" },
                        {
                          text: "Löschen",
                          style: "destructive",
                          onPress: () => {
                            deleteUserRecipe(r.id).then(setUserRecipes);
                            setExpandedId(null);
                          },
                        },
                      ])
                    }
                  >
                    <Text style={styles.libBtnDelete}>🗑</Text>
                  </Pressable>
                </>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* QR-Teilen-Modal: anderer Handy-Scanner liest den Code direkt ein */}
      <Modal
        visible={shareRecipe !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setShareRecipe(null)}
      >
        <Pressable style={styles.qrBackdrop} onPress={() => setShareRecipe(null)}>
          <Pressable style={styles.qrCard} onPress={() => {}}>
            <Text style={styles.qrTitle}>
              {shareRecipe?.emoji} {shareRecipe?.title}
            </Text>
            {shareRecipe && (
              <View style={styles.qrBox}>
                <QRCode
                  value={recipeToQrPayload(shareRecipe)}
                  size={230}
                  backgroundColor="#fffdf8"
                  color="#3d3327"
                />
              </View>
            )}
            <Text style={styles.qrNote}>
              Zum Teilen mit Scan-Journal scannen — das Rezept landet direkt in
              der Bibliothek.
            </Text>
            <Pressable
              style={styles.qrClose}
              onPress={() => setShareRecipe(null)}
            >
              <Text style={styles.qrCloseText}>Fertig</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function RecipeCard({
  match,
  expanded,
  onToggle,
}: {
  match: RecipeMatch;
  expanded: boolean;
  onToggle: () => void;
}) {
  const r = match.recipe;
  const cookable = match.portions > 0;
  return (
    <View style={styles.card}>
      <Pressable onPress={onToggle}>
        <View style={styles.cardHead}>
          <Text style={styles.emoji}>{r.emoji}</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{r.title}</Text>
            <Text style={styles.sub}>
              {r.timeMin} Min · {match.owned.length}/{r.ingredients.length}{" "}
              Zutaten da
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
        {!cookable && (
          <Text style={styles.hintText}>
            {match.owned.length}/{r.ingredients.length} Zutaten vorhanden —
            tippen fürs Detail.
          </Text>
        )}
      </Pressable>

      {expanded && (
        <View style={styles.detail}>
          <Text style={styles.detailTitle}>
            {cookable
              ? `Für ${match.portions} Portion${match.portions === 1 ? "" : "en"} reicht alles:`
              : "Zutaten-Check (Ziel: 1 Portion):"}
          </Text>
          {match.owned.map((o) => {
            const need = o.ingredient.gramsPerPerson * Math.max(match.portions, 1);
            const enough = (o.availableGrams ?? 0) >= need;
            return (
              <View key={o.ingredient.name} style={styles.ingRow}>
                <Text style={styles.ingMark}>{enough ? "✓" : "⚠️"}</Text>
                <Text style={styles.ingText}>
                  {o.ingredient.name}: {o.availableGrams ?? "?"} g da
                  {enough
                    ? ` — benötigt ${need} g`
                    : ` — benötigt ${need} g, zu wenig`}
                </Text>
              </View>
            );
          })}
          {match.missing.map((m) => (
            <View key={m.ingredient.name} style={styles.ingRow}>
              <Text style={styles.ingMarkMissing}>✗</Text>
              <Text style={styles.ingTextMissing}>
                {m.ingredient.name}: nicht im Bestand
              </Text>
            </View>
          ))}

          <Text style={styles.detailTitle}>Zubereitung ({r.timeMin} Min)</Text>
          {r.steps.map((s, i) => (
            <Text key={i} style={styles.step}>
              {i + 1}. {s}
            </Text>
          ))}

          {shoppingList(match, match.portions).length > 0 && (
            <>
              <Text style={styles.detailTitle}>🛒 Einkaufsliste</Text>
              {shoppingList(match, match.portions).map((s) => (
                <Text key={s.name} style={styles.shopItem}>
                  • {s.name}: {s.neededGrams} g
                  {s.haveGrams !== undefined
                    ? ` (vorhanden ${s.haveGrams} g, fehlen ${Math.max(s.neededGrams - s.haveGrams, 0)} g)`
                    : ""}
                </Text>
              ))}
            </>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#faf5ec" },
  content: { padding: 16, paddingBottom: 32 },
  intro: { color: "#9a8b72", fontSize: 13, marginBottom: 12 },
  empty: { color: "#9a8b72", fontSize: 14, textAlign: "center", marginTop: 24, lineHeight: 20 },
  card: { backgroundColor: "#fffdf8", borderRadius: 16, borderWidth: 1, borderColor: "#ece2cf", padding: 14, marginBottom: 12 },
  cardHead: { flexDirection: "row", alignItems: "center" },
  emoji: { fontSize: 26, marginRight: 10 },
  title: { color: "#3d3327", fontSize: 16, fontWeight: "800" },
  sub: { color: "#9a8b72", fontSize: 12, marginTop: 2 },
  portionBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  portionOk: { backgroundColor: "#e3efe6" },
  portionSoon: { backgroundColor: "#f5e8c8" },
  portionText: { fontSize: 12, fontWeight: "800" },
  portionTextOk: { color: "#2f7d4f" },
  portionTextSoon: { color: "#9c7a12" },
  hintText: { color: "#9a8b72", fontSize: 12, marginTop: 8 },
  detail: { marginTop: 12, borderTopWidth: 1, borderTopColor: "#ece2cf", paddingTop: 10 },
  detailTitle: { color: "#3d3327", fontWeight: "800", fontSize: 13, marginBottom: 6, marginTop: 4 },
  ingRow: { flexDirection: "row", marginVertical: 2 },
  ingMark: { color: "#2f7d4f", fontWeight: "900", width: 22 },
  ingMarkMissing: { color: "#b3401e", fontWeight: "900", width: 22 },
  ingText: { color: "#3d3327", fontSize: 13, flex: 1 },
  ingTextMissing: { color: "#b3401e", fontSize: 13, flex: 1 },
  step: { color: "#3d3327", fontSize: 13, lineHeight: 19, marginBottom: 4 },
  shopItem: { color: "#b35c2e", fontSize: 13, marginBottom: 3, fontWeight: "600" },
  libHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 20 },
  libTitle: { color: "#3d3327", fontWeight: "800", fontSize: 16 },
  createBtn: { backgroundColor: "#2f7d4f", borderRadius: 16, paddingHorizontal: 12, paddingVertical: 7 },
  createBtnText: { color: "#fff", fontWeight: "800", fontSize: 12 },
  libHint: { color: "#9a8b72", fontSize: 12, marginVertical: 8, lineHeight: 17 },
  libRow: { flexDirection: "row", alignItems: "center", backgroundColor: "#fffdf8", borderRadius: 14, borderWidth: 1, borderColor: "#ece2cf", padding: 10, marginBottom: 8 },
  libEmoji: { fontSize: 20, marginRight: 8 },
  libName: { color: "#3d3327", fontSize: 14, fontWeight: "700" },
  libSub: { color: "#9a8b72", fontSize: 11, marginTop: 1 },
  libBtn: { backgroundColor: "#e3efe6", borderRadius: 10, paddingHorizontal: 9, paddingVertical: 6, marginLeft: 6 },
  libBtnText: { color: "#2f7d4f", fontWeight: "800", fontSize: 12 },
  libBtnDelete: { color: "#b3401e", fontSize: 12 },
  qrBackdrop: { flex: 1, backgroundColor: "rgba(61,51,39,0.55)", alignItems: "center", justifyContent: "center", padding: 24 },
  qrCard: { width: "100%", maxWidth: 340, backgroundColor: "#fffdf8", borderRadius: 20, padding: 20, alignItems: "center" },
  qrTitle: { color: "#3d3327", fontSize: 16, fontWeight: "800", marginBottom: 14, textAlign: "center" },
  qrBox: { padding: 12, borderRadius: 12, backgroundColor: "#fffdf8", borderWidth: 1, borderColor: "#ece2cf" },
  qrNote: { color: "#9a8b72", fontSize: 12, textAlign: "center", marginTop: 12, lineHeight: 17 },
  qrClose: { backgroundColor: "#2f7d4f", borderRadius: 20, paddingVertical: 10, paddingHorizontal: 28, marginTop: 14 },
  qrCloseText: { color: "#fff", fontWeight: "800" },
});
