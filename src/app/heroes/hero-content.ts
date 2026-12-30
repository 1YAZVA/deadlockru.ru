import { htmlToParagraphs, type HeroAbility, type HeroDetail, type HeroItemPick, type Item } from "@/lib/pages-data";
import { isBrokerItem } from "@/lib/broker-items";

/** Keep hero-specific powers, not the generic movement / melee controls. */
export function heroAbilities(detail: HeroDetail | null): HeroAbility[] {
  const abilities = detail?.extra?.abilities;
  if (!Array.isArray(abilities)) return [];
  const seen = new Set<string>();
  return abilities.filter((a) => {
    if (!a || !a.className || !a.name || ["innate", "melee"].includes(a.abilityType)) return false;
    if (seen.has(a.className)) return false;
    seen.add(a.className);
    return true;
  });
}

export function abilityName(a: HeroAbility): string {
  const name = a.nameRu?.trim();
  return name && !/[a-z]_[a-z]/i.test(name) ? name : a.name;
}

export function abilityParagraphs(a: HeroAbility, heroName: string): string[] {
  // Inline SVGs may contain kilobytes of paths; never inline third-party markup here.
  const raw = a.descriptionRu || a.description || "";
  const text = raw.replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/[\r\n]+/g, " ")
    .replace(/<(?:img|br)\b[^>]*>/gi, (tag) => /^<br/i.test(tag) ? "\n" : " ")
    .replace(/<\/(?:p|div|li)>/gi, "\n")
    .replace(/\{s:hero_name\}/g, () => heroName);
  return htmlToParagraphs(text).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
}

export function heroPopularItems(detail: HeroDetail | null, items: Item[]): { item: Item; pick: HeroItemPick }[] {
  const raw = detail?.extra?.topItems;
  if (!Array.isArray(raw)) return [];
  const byId = new Map(items.filter((i) => !isBrokerItem(i)).map((i) => [i.id, i]));
  const seen = new Set<string>();
  const result: { item: Item; pick: HeroItemPick }[] = [];
  for (const pick of [...raw].sort((a, b) => (b?.matches ?? 0) - (a?.matches ?? 0))) {
    if (!pick || !Number.isInteger(pick.matches) || pick.matches < 100 || !Number.isFinite(pick.winRate) || pick.winRate < 0 || pick.winRate > 100) continue;
    const item = byId.get(pick.itemId);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    result.push({ item, pick });
    if (result.length === 6) break;
  }
  return result;
}
