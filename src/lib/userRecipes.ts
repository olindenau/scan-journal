// Eigene (importierte + selbst angelegte) Rezepte, lokal gespeichert.
// Mitgelieferte Rezepte gelten als "geändert", sobald ein eigenes mit
// gleicher id existiert; "gelöschte" werden per Hidden-Liste gefiltert.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Recipe, recipes as builtinRecipes } from "../data/recipes";

const KEY = "scan-journal:user-recipes";
const HIDDEN_KEY = "scan-journal:hidden-recipes";

export async function loadUserRecipes(): Promise<Recipe[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function persistUserRecipes(recipes: Recipe[]): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(recipes));
}

async function getHidden(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(HIDDEN_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

/** Anlegen oder überschreiben (anhand der id). */
export async function upsertRecipe(recipe: Recipe): Promise<Recipe[]> {
  const all = await loadUserRecipes();
  const i = all.findIndex((r) => r.id === recipe.id);
  if (i >= 0) all[i] = recipe;
  else all.unshift(recipe);
  await persistUserRecipes(all);
  return all;
}

/**
 * Rezept aus der Bibliothek nehmen: eigene Rezepte werden entfernt,
 * mitgelieferte wandeln auf die Hidden-Liste (Original bleibt im Code).
 */
export async function deleteUserRecipe(id: string): Promise<void> {
  const all = await loadUserRecipes();
  await persistUserRecipes(all.filter((r) => r.id !== id));
  if (builtinRecipes.some((r) => r.id === id)) {
    const hidden = await getHidden();
    if (!hidden.includes(id)) {
      await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...hidden, id]));
    }
  }
}

/**
 * Die effektive Bibliothek: eigene Rezepte (geänderte Originale überschreiben
 * die mitgelieferten) plus alle nicht gelöschten Originale.
 */
export async function loadLibrary(): Promise<Recipe[]> {
  const [user, hidden] = await Promise.all([loadUserRecipes(), getHidden()]);
  const userIds = new Set(user.map((u) => u.id));
  const originals = builtinRecipes.filter(
    (r) => !hidden.includes(r.id) && !userIds.has(r.id)
  );
  return [...user, ...originals];
}
