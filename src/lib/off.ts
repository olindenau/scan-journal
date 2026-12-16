// Anreicherung über die Open-*Facts-Familie (freie Produktdatenbanken, kein API-Key nötig):
// Lebensmittel, Kosmetik und Alltagsprodukte werden parallel abgefragt,
// der erste Treffer gewinnt.
export type ProductInfo = {
  name?: string;
  brand?: string;
  quantity?: string;
  imageUrl?: string;
  categories?: string;
  source?: string;
};

// Alle drei Datenbanken teilen dieselbe API-Struktur (v2, JSON, gleiche Felder).
const SOURCES = [
  { url: "https://world.openfoodfacts.org", label: "OFF" },
  { url: "https://world.openbeautyfacts.org", label: "Beauty" },
  { url: "https://world.openproductsfacts.org", label: "Products" },
];

const FIELDS =
  "product_name,product_name_de,brands,quantity,categories,image_front_url";

async function fetchFrom(
  baseUrl: string,
  code: string
): Promise<ProductInfo | null> {
  try {
    const res = await fetch(
      `${baseUrl}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`
    );
    if (!res.ok) return null;
    const json = await res.json();
    if (json.status !== 1 || !json.product) return null;
    const p = json.product;
    return {
      name: p.product_name_de || p.product_name || undefined,
      brand: p.brands || undefined,
      quantity: p.quantity || undefined,
      categories: p.categories || undefined,
      // großes Front-Bild vorziehen, kleineres als Fallback
      imageUrl: p.image_front_url || p.image_small_url || undefined,
    };
  } catch {
    return null; // offline oder unbekanntes Produkt → Fallback im UI
  }
}

export async function fetchProductInfo(code: string): Promise<ProductInfo | null> {
  // Promise.allSettled wartet auf alle drei, egal ob einer fehlschlägt —
  // genau richtig, wenn Quellen offline oder langsam sein können.
  const results = await Promise.allSettled(
    SOURCES.map((s) => fetchFrom(s.url, code))
  );
  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    if (r.status === "fulfilled" && r.value) {
      return { ...r.value, source: SOURCES[i].label };
    }
  }
  return null;
}
