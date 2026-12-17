export type SortMode = "mhd-asc" | "mhd-desc" | "name-asc" | "name-desc" | "added";

export const SORT_OPTIONS: { key: SortMode; label: string }[] = [
  { key: "mhd-asc", label: "MHD: bald zuerst" },
  { key: "mhd-desc", label: "MHD: spät zuerst" },
  { key: "name-asc", label: "Name: A → Z" },
  { key: "name-desc", label: "Name: Z → A" },
  { key: "added", label: "Zuletzt hinzugefügt" },
];

export const sortLabel = (m: SortMode) =>
  SORT_OPTIONS.find((o) => o.key === m)?.label ?? "MHD: bald zuerst";
