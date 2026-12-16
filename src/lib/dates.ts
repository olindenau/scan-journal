// Kleine Datums-Helfer: alle Zeiten in Unix-ms, Anzeige deutsch.

export function addDays(days: number, from: number = Date.now()): number {
  return from + days * 24 * 60 * 60 * 1000;
}

export function formatDate(ms?: number): string {
  if (!ms) return "—";
  return new Date(ms).toLocaleDateString("de-DE");
}

/** Tage bis zum Datum (negativ = überfällig), gerundet auf ganze Tage. */
export function daysUntil(ms: number): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(ms);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}
