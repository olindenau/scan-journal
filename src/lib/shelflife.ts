// Haltbarkeits-Defaults: Die Kategorie aus der Produktdatenbank liefert eine
// plausible Mindesthaltbarkeit. Zahlen sind bewusst grobe Schätzwerte —
// der Nutzer tippt sie ja nur an, statt sie einzugeben.

const RULES: Array<[RegExp, number]> = [
  // kurz haltbar zuerst prüfen (Reihenfolge = Priorität)
  [/fisch|fish|fleisch|meat|wurst|salami|h(ä|ae)hnchen|chicken|pute|lachs|salmon/i, 3],
  [/joghurt|yogurt|jogh|milch|milk|k(ä|ae)se|cheese|sahne|cream|quark|butter|kefir/i, 10],
  [/brot|bread|br(ö|oe)tchen|bagel|toast/i, 5],
  [/obst|fruit|gem(ü|ue)se|vegetable|salat|salad|beere|berry/i, 7],
  [/tofu|vegan.*(aufstrich|spread)| Hummus |hummus|dip/i, 10],
  [/sauce|ketchup|mayo|pesto|dress|senf|mustard/i, 90],
  [/schokolade|chocolate|s(ü|ue)(ß|ss)igkeit|candy|snack|chips|keks|cookie|riegel|bar/i, 180],
  [/saft|juice|wasser|water|limo|cola|bier|beer|wein|wine|sekt/i, 365],
  [/konserve|canned|dose|glas.*(eingelegt|pickled)/i, 730],
  // Non-Food: Kosmetik/Haushalt → lange haltbar
  [/shampoo|seife|soap|deo|deodorant|zahnpasta|toothpaste|cosmetic|creme|lotion|body.?wash/i, 730],
  [/putzmittel|cleaner|sp(ü|ue)lmittel|detergent|waschmittel/i, 1095],
];

/** Vorschlag in Tagen, oder null, wenn nichts passt (→ allgemeiner Fallback im UI). */
export function suggestShelfLifeDays(categories?: string): number | null {
  if (!categories) return null;
  for (const [pattern, days] of RULES) {
    if (pattern.test(categories)) return days;
  }
  return null;
}

export const FALLBACK_DAYS = 30;
