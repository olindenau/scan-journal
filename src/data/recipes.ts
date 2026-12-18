// Lokale Rezeptbibliothek: Zutaten mit Gramm pro Person.
// keywords matchen gegen den Produktnamen (kleingeschrieben, enthält-Prüfung).
export type RecipeIngredient = {
  name: string;
  keywords: string[];
  /** Gramm (bzw. ml ≈ g) pro Person */
  gramsPerPerson: number;
};

export type Recipe = {
  id: string;
  emoji: string;
  title: string;
  timeMin: number;
  /** Eigenes Foto (lokale Datei-URI) — ersetzt das Emoji als Icon. */
  imageUrl?: string;
  /** Urheber (Name aus den Einstellungen des Teilers) — bei importierten
   * Rezepten gesetzt, Anzeige als "von <Name>" statt "eigen". */
  owner?: string;
  ingredients: RecipeIngredient[];
  steps: string[];
};

export const recipes: Recipe[] = [
  {
    id: "pfannkuchen",
    emoji: "🥞",
    title: "Pfannkuchen",
    timeMin: 25,
    ingredients: [
      { name: "Mehl", keywords: ["mehl", "flour"], gramsPerPerson: 100 },
      { name: "Milch", keywords: ["milch", "hafermilch", "hafer"], gramsPerPerson: 120 },
      { name: "Eier", keywords: ["ei ", "eier", "egg"], gramsPerPerson: 55 },
      { name: "Zucker", keywords: ["zucker", "sugar"], gramsPerPerson: 10 },
      { name: "Butter", keywords: ["butter", "margarine"], gramsPerPerson: 10 },
    ],
    steps: [
      "Mehl, Milch und Eier zu einem glatten Teig verrühren, Zucker unterrühren.",
      "Butter in der Pfanne erhitzen, Teig dünn einfüllen.",
      "Von beiden Seiten goldbraun backen.",
    ],
  },
  {
    id: "ruehrei",
    emoji: "🍳",
    title: "Rührei mit Gemüse",
    timeMin: 15,
    ingredients: [
      { name: "Eier", keywords: ["ei ", "eier", "egg"], gramsPerPerson: 110 },
      { name: "Paprika", keywords: ["paprika"], gramsPerPerson: 80 },
      { name: "Tomaten", keywords: ["tomate"], gramsPerPerson: 60 },
      { name: "Butter", keywords: ["butter", "margarine"], gramsPerPerson: 10 },
    ],
    steps: [
      "Gemüse klein schneiden und in Butter kurz andünsten.",
      "Verquirlte Eier dazugeben und bei niedriger Hitze stocken lassen.",
      "Mit Salz und Pfeffer abschmecken.",
    ],
  },
  {
    id: "nudel-tomate",
    emoji: "🍝",
    title: "Nudeln mit Tomatensauce",
    timeMin: 20,
    ingredients: [
      { name: "Nudeln", keywords: ["nudel", "pasta", "spaghetti"], gramsPerPerson: 100 },
      { name: "Tomaten", keywords: ["tomate", "passata"], gramsPerPerson: 150 },
      { name: "Öl", keywords: ["öl", "oil"], gramsPerPerson: 10 },
      { name: "Käse", keywords: ["käse", "gouda", "parmesan", "feta"], gramsPerPerson: 20 },
    ],
    steps: [
      "Nudeln in Salzwasser kochen.",
      "Tomaten mit Öl 10 Minuten einkochen, würzen.",
      "Nudeln mischen, Käse darüber reiben.",
    ],
  },
  {
    id: "kartoffelsuppe",
    emoji: "🥔",
    title: "Kartoffelsuppe",
    timeMin: 40,
    ingredients: [
      { name: "Kartoffeln", keywords: ["kartoffel"], gramsPerPerson: 250 },
      { name: "Karotten", keywords: ["karotte", "möhre", "mohre", "carrot"], gramsPerPerson: 80 },
      { name: "Zwiebeln", keywords: ["zwiebel", "onion"], gramsPerPerson: 40 },
      { name: "Sahne", keywords: ["sahne", "cream"], gramsPerPerson: 20 },
    ],
    steps: [
      "Gemüse schälen, würfeln, in der Brühe 20 Minuten kochen.",
      "Fein pürieren, Sahne einrühren.",
      "Mit Salz, Pfeffer und Muskat abschmecken.",
    ],
  },
  {
    id: "reis-pfanne",
    emoji: "🍚",
    title: "Reis-Gemüse-Pfanne",
    timeMin: 30,
    ingredients: [
      { name: "Reis", keywords: ["reis", "rice"], gramsPerPerson: 90 },
      { name: "Erbsen", keywords: ["erbse", "pea"], gramsPerPerson: 60 },
      { name: "Paprika", keywords: ["paprika"], gramsPerPerson: 70 },
      { name: "Zwiebeln", keywords: ["zwiebel", "onion"], gramsPerPerson: 30 },
    ],
    steps: [
      "Reis kochen, Gemüse in der Pfanne anbraten.",
      "Alles zusammen schwenken, würzen.",
      "Optional mit Ei verfeinern.",
    ],
  },
  {
    id: "haferbrei",
    emoji: "🥣",
    title: "Haferbrei mit Banane",
    timeMin: 10,
    ingredients: [
      { name: "Haferflocken", keywords: ["hafer", "oat"], gramsPerPerson: 60 },
      { name: "Milch", keywords: ["milch", "hafermilch"], gramsPerPerson: 150 },
      { name: "Banane", keywords: ["banane", "banana"], gramsPerPerson: 60 },
      { name: "Honig oder Zucker", keywords: ["honig", "zucker"], gramsPerPerson: 10 },
    ],
    steps: [
      "Haferflocken mit Milch aufkochen, 5 Minuten quellen lassen.",
      "Banane schneiden, unterheben.",
      "Mit Honig oder Zucker süßen.",
    ],
  },
  {
    id: "kaese-toast",
    emoji: "🧇",
    title: "Käse-Toast",
    timeMin: 10,
    ingredients: [
      { name: "Toastbrot", keywords: ["toast", "brot", "bread"], gramsPerPerson: 60 },
      { name: "Käse", keywords: ["käse", "gouda", "edamer"], gramsPerPerson: 30 },
      { name: "Butter", keywords: ["butter", "margarine"], gramsPerPerson: 10 },
    ],
    steps: [
      "Toast mit Butter bestreichen, Käse belegen.",
      "Im Ofen oder Toaster überbacken, bis der Käse schmilzt.",
    ],
  },
  {
    id: "tomatensalat",
    emoji: "🥗",
    title: "Tomatensalat mit Feta",
    timeMin: 10,
    ingredients: [
      { name: "Tomaten", keywords: ["tomate"], gramsPerPerson: 200 },
      { name: "Feta oder Käse", keywords: ["feta", "käse"], gramsPerPerson: 40 },
      { name: "Öl", keywords: ["öl", "oil"], gramsPerPerson: 10 },
    ],
    steps: [
      "Tomaten in Scheiben schneiden.",
      "Feta darüber bröseln, mit Öl und Gewürzen anmachen.",
    ],
  },
];
