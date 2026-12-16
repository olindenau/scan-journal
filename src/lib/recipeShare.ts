// Rezept <-> QR-Payload. Präfix erkennt eigene QRs im Produkt-Scanner.
import { Recipe } from "../data/recipes";
import { upsertRecipe } from "./userRecipes";

export const RECIPE_QR_PREFIX = "SCANJOURNAL1:";

/** Kompaktes JSON — QR-Codes fassen ~1–2 KB, ein schlankes Rezept passt. */
export function recipeToQrPayload(recipe: Recipe): string {
  const compact = {
    i: recipe.id,
    e: recipe.emoji,
    t: recipe.title,
    m: recipe.timeMin,
    z: recipe.ingredients.map((g) => ({
      n: g.name,
      k: g.keywords,
      g: g.gramsPerPerson,
    })),
    s: recipe.steps,
  };
  return RECIPE_QR_PREFIX + JSON.stringify(compact);
}

function fromCompact(c: any): Recipe | null {
  if (!c || typeof c.t !== "string" || !Array.isArray(c.z)) return null;
  const ingredients = c.z
    .filter(
      (g: any) =>
        g &&
        typeof g.n === "string" &&
        Array.isArray(g.k) &&
        typeof g.g === "number" &&
        g.g > 0
    )
    .map((g: any) => ({
      name: g.n,
      keywords: g.k.filter((k: any) => typeof k === "string"),
      gramsPerPerson: g.g,
    }));
  if (ingredients.length === 0) return null;
  return {
    id: typeof c.i === "string" && c.i ? c.i : `user-${Date.now()}`,
    emoji: typeof c.e === "string" ? c.e : "🍲",
    title: c.t,
    timeMin: typeof c.m === "number" ? c.m : 30,
    ingredients,
    steps: Array.isArray(c.s) ? c.s.filter((s: any) => typeof s === "string") : [],
  };
}

/**
 * QR-Inhalt importieren. Gibt das Rezept zurück oder null bei ungültigem Inhalt.
 * (Alles, was kein Rezept ist, behandelt der Scanner als normales Produkt.)
 */
export async function importRecipePayload(
  payload: string
): Promise<{ recipe: Recipe } | { error: string } | null> {
  if (!payload.startsWith(RECIPE_QR_PREFIX)) return null;
  try {
    const recipe = fromCompact(JSON.parse(payload.slice(RECIPE_QR_PREFIX.length)));
    if (!recipe) return { error: "Ungültiger Rezept-QR" };
    await upsertRecipe(recipe);
    return { recipe };
  } catch {
    return { error: "Rezept-QR konnte nicht gelesen werden" };
  }
}
