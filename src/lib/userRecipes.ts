// Eigene (importierte + selbst angelegte) Rezepte, lokal gespeichert.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Recipe } from "../data/recipes";

const KEY = "scan-journal:user-recipes";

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

/** Anlegen oder überschreiben (anhand der id). */
export async function upsertRecipe(recipe: Recipe): Promise<Recipe[]> {
  const all = await loadUserRecipes();
  const i = all.findIndex((r) => r.id === recipe.id);
  if (i >= 0) all[i] = recipe;
  else all.unshift(recipe);
  await persistUserRecipes(all);
  return all;
}

export async function deleteUserRecipe(id: string): Promise<Recipe[]> {
  const all = await loadUserRecipes();
  const next = all.filter((r) => r.id !== id);
  await persistUserRecipes(next);
  return next;
}
