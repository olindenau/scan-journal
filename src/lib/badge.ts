// Ampel-Logik für MHD-Badges: Grün (früh), Gelb (bald), Rot (kritisch/überfällig).
export type BadgeStyle = "gruen" | "gelb" | "rot";

export function badgeInfo(left: number | null): {
  style: BadgeStyle;
  text: string;
} | null {
  if (left === null) return null; // kein MHD gesetzt
  if (left < 0) return { style: "rot", text: "überfällig!" };
  if (left === 0) return { style: "rot", text: "heute!" };
  if (left <= 3) return { style: "rot", text: `in ${left} Tg.` };
  if (left <= 7) return { style: "gelb", text: `in ${left} Tg.` };
  return { style: "gruen", text: `in ${left} Tg.` };
}
