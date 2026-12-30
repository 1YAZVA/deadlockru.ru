/** Единые русские метки и цвета ролей для каталога, карточек и инструментов. */
export const HERO_ROLES: Record<string, { label: string; plural: string; color: string }> = {
  mystic: { label: "Мистик", plural: "Мистики", color: "#b49ae8" },
  marksman: { label: "Стрелок", plural: "Стрелки", color: "#e9ab67" },
  brawler: { label: "Боец", plural: "Бойцы", color: "#72c58b" },
  assassin: { label: "Убийца", plural: "Убийцы", color: "#e47e71" },
  healer: { label: "Целитель", plural: "Целители", color: "#76c6e7" },
  "": { label: "Герой", plural: "Герои", color: "#c8a96a" },
};
export function heroRoleInfo(role?: string | null) {
  return HERO_ROLES[role?.toLowerCase() ?? ""] ?? HERO_ROLES[""];
}
