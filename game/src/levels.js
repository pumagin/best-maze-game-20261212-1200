// Level ladder: each vault is larger, darker and better guarded than the last.

export const THEMES = [
  { name: "The Drowned Steps", wall: "#3d4a7d", wallTop: "#5a6cae", floor: "#232a47", floorAlt: "#1d2440", accent: "#35e0c8", fog: "#05070f" },
  { name: "Mosslight Galleries", wall: "#2f5d4a", wallTop: "#478a6b", floor: "#1d352c", floorAlt: "#182c25", accent: "#8fe388", fog: "#04100b" },
  { name: "Ember Vaults", wall: "#6e3b34", wallTop: "#9a5547", floor: "#38201f", floorAlt: "#2e1a1a", accent: "#ffb04d", fog: "#120606" },
  { name: "Frostbound Archive", wall: "#3c5a78", wallTop: "#5d84ab", floor: "#22344a", floorAlt: "#1b2b3f", accent: "#9be7ff", fog: "#050b14" },
  { name: "The Violet Deep", wall: "#4c3670", wallTop: "#6f4fa0", floor: "#2a1f45", floorAlt: "#231a3b", accent: "#d3a6ff", fog: "#0a0516" },
];

export function levelSpec(level) {
  const tier = Math.min(level - 1, 9);
  return {
    level,
    theme: THEMES[(level - 1) % THEMES.length],
    cols: 15 + tier * 2,
    rows: 11 + tier,
    braid: 0.06 + tier * 0.012,
    gems: 4 + tier,
    traps: Math.max(0, tier * 2 - 1),
    wraiths: level < 2 ? 0 : Math.min(1 + Math.floor(tier / 2), 4),
    oilFlasks: 1 + Math.floor(tier / 3),
    parSeconds: 55 + tier * 22,
    sight: Math.max(3.4, 4.6 - tier * 0.12),
  };
}

export function levelTitle(level) {
  const spec = levelSpec(level);
  return `Level ${level} · ${spec.theme.name}`;
}
