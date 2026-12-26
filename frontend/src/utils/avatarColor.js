// Deterministic, pleasant color for a company/initial badge when there's no
// logo to show - the same name always gets the same color (so it stays
// recognizable as you browse), and different companies get visual variety
// instead of every fallback badge being the same flat blue square.
const PALETTE = [
  { bg: "linear-gradient(135deg, #eef2ff, #e0e7ff)", fg: "#4338ca" }, // indigo
  { bg: "linear-gradient(135deg, #ecfdf5, #d1fae5)", fg: "#047857" }, // emerald
  { bg: "linear-gradient(135deg, #fff7ed, #ffedd5)", fg: "#c2410c" }, // orange
  { bg: "linear-gradient(135deg, #fdf2f8, #fce7f3)", fg: "#be185d" }, // pink
  { bg: "linear-gradient(135deg, #eff6ff, #dbeafe)", fg: "#1d4ed8" }, // blue
  { bg: "linear-gradient(135deg, #f5f3ff, #ede9fe)", fg: "#6d28d9" }, // violet
  { bg: "linear-gradient(135deg, #f0fdfa, #ccfbf1)", fg: "#0f766e" }, // teal
];

export const avatarColorFor = (name = "") => {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return PALETTE[hash % PALETTE.length];
};
