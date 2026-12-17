// Rezept-Matching: gescannte Produkte gegen die Rezeptbibliothek.
// Mengen kommen aus der Produktdatenbank ("400 g e" → 400), Portionen = Gramm /
// Gramm-pro-Person, begrenzt durch die knappste vorhandene Zutat.
import { Recipe, recipes, RecipeIngredient } from "../data/recipes";
import { Scan } from "./storage";

/** "400 g e" → 400, "1,5 kg" → 1500, "1 l" → 1000 (ml/l ≈ g, Näherung). */
export function parseGrams(quantity?: string): number | null {
  if (!quantity) return null;
  const m = quantity.toLowerCase().match(/([\d,.]+)\s*(kg|g|l|ml)/);
  if (!m) return null;
  let v = parseFloat(m[1].replace(",", "."));
  if (Number.isNaN(v)) return null;
  if (m[2] === "kg" || m[2] === "l") v *= 1000;
  return Math.round(v);
}

export type IngredientStatus = {
  ingredient: RecipeIngredient;
  product?: Scan;
  availableGrams?: number;
  /** Portionen, die diese Zutat allein hergibt (∞-Ersatz: Number.MAX_SAFE_INTEGER) */
  enoughForPortions: number;
  /** true, wenn die Zutat gar nicht im Bestand ist */
  missing?: boolean;
};

export type RecipeMatch = {
  recipe: Recipe;
  /** Portionen, die mit den vorhandenen Zutaten möglich sind (0 = fast) */
  portions: number;
  owned: IngredientStatus[];
  missing: IngredientStatus[];
};

const UNLIMITED = Number.MAX_SAFE_INTEGER;

function matchProduct(
  ing: RecipeIngredient,
  products: Scan[],
  used: Set<number>
): Scan | undefined {
  // Der Zutatenname gilt immer als implizites Schlüsselwort —
  // zusätzliche Schlüsselwörter sind nur für Abkürzungen/Synonyme nötig.
  const keywords = [ing.name.toLowerCase(), ...ing.keywords];
  return products.find(
    (p) =>
      !used.has(p.timestamp) &&
      keywords.some((k) => k.length > 2 && (p.name ?? "").toLowerCase().includes(k))
  );
}

export function checkIngredients(
  recipe: Recipe,
  products: Scan[]
): { owned: IngredientStatus[]; missing: IngredientStatus[] } {
  const used = new Set<number>();
  const owned: IngredientStatus[] = [];
  const missing: IngredientStatus[] = [];

  for (const ing of recipe.ingredients) {
    const product = matchProduct(ing, products, used);
    if (!product) {
      missing.push({ ingredient: ing, missing: true, enoughForPortions: 0 });
      continue;
    }
    used.add(product.timestamp);
    const grams = parseGrams(product.quantity);
    const enough =
      grams && ing.gramsPerPerson > 0
        ? Math.floor(grams / ing.gramsPerPerson)
        : 0;
    owned.push({
      ingredient: ing,
      product,
      availableGrams: grams ?? undefined,
      enoughForPortions: enough,
    });
  }

  return { owned, missing };
}

export function findRecipes(
  selected: Scan[],
  library: Recipe[] = recipes
): RecipeMatch[] {
  const results: RecipeMatch[] = [];

  for (const recipe of library) {
    const { owned, missing } = checkIngredients(recipe, selected);
    if (owned.length === 0) continue; // nichts davon vorhanden → nicht anzeigen
    const portions = Math.min(...owned.map((o) => o.enoughForPortions));
    results.push({ recipe, portions, owned, missing });
  }

  // beste zuerst: voll machbar vor "fast", dann nach Anzahl vorhandener Zutaten
  return results.sort(
    (a, b) =>
      Math.sign(b.portions) - Math.sign(a.portions) ||
      b.owned.length - a.owned.length ||
      a.recipe.timeMin - b.recipe.timeMin
  );
}

/** Einkaufsliste: was fehlt komplett oder reicht nicht für n Portionen. */
export function shoppingList(
  match: RecipeMatch,
  portions: number
): Array<{ name: string; neededGrams: number; haveGrams?: number }> {
  const target = Math.max(portions, 1);
  const list: Array<{ name: string; neededGrams: number; haveGrams?: number }> = [];
  for (const o of match.owned) {
    const needed = o.ingredient.gramsPerPerson * target;
    if ((o.availableGrams ?? 0) < needed) {
      list.push({
        name: o.ingredient.name,
        neededGrams: needed,
        haveGrams: o.availableGrams,
      });
    }
  }
  for (const m of match.missing) {
    list.push({ name: m.ingredient.name, neededGrams: m.ingredient.gramsPerPerson * target });
  }
  return list;
}

export type { Recipe };
