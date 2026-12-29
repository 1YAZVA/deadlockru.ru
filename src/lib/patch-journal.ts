import type { Hero, Item, Patch } from "./pages-data";
import { heroSlug, itemSlug } from "./slugs";

export type JournalCategory = "general" | "heroes" | "items";
export type ChangeTone = "buff" | "nerf" | "fix" | "neutral";
export type JournalEntity = { name: string; image: string; href: string; category: "heroes" | "items" };
export type Change = { text: string; tone: ChangeTone };
export type ChangeGroup = { label: string; entity?: JournalEntity; changes: Change[] };
export type Journal = { groups: Record<JournalCategory, ChangeGroup[]>; count: number; partial: boolean; excerpt: string; highlights: string[] };

const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[«»“”"'']/g, "").replace(/\s+/g, " ").trim();

export function patchLines(html: string): string[] {
  return html
    .replace(/<(script|style|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(?:p|div|li|h[1-6]|ul|ol)>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n— ")
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:nbsp|#160);/gi, " ")
    .replace(/&(?:quot|#34);/gi, '"')
    .replace(/&(?:apos|#39|#039);/gi, "'")
    .replace(/&(?:mdash|#8212);/gi, "—")
    .replace(/&(?:ndash|#8211);/gi, "–")
    .replace(/&amp;/gi, "&")
    .split(/\n+/).map(s => s.replace(/\s+/g, " ").trim()).filter(Boolean);
}

function sectionOf(line: string): JournalCategory | undefined {
  const name = normalize(line.replace(/^[\[\s]+|[\]:\s]+$/g, ""));
  if (/^(общее|общие изменения|general|gameplay|игровые механики)$/.test(name)) return "general";
  if (/^(герои|heroes|hero changes)$/.test(name)) return "heroes";
  if (/^(предметы|items|item changes)$/.test(name)) return "items";
}

// Deliberately conservative: don't call mixed changes or ambiguous directions buffs/nerfs.
export function changeTone(text: string): ChangeTone {
  const value = normalize(text.split(":").slice(1).join(":") || text);
  if (/исправлен|исправлена|fixed\b|bug fix/.test(value)) return "fix";
  const up = /увеличен|увеличив|повышен|increased\b|raised\b/.test(value);
  const down = /уменьшен|снижен|сокращен|reduced\b|decreased\b|lowered\b/.test(value);
  if (up === down || /вместо.*(?: и |,)|одновременно| но |rather than|\bbut\b|\band\b/.test(value)) return "neutral";
  if (/перезарядк|cooldown/.test(value) && !/снижени[ея]|сокращени[ея]|уменьшени[ея]|reduction|refund/.test(value)) return down ? "buff" : "nerf";
  if (/урон|здоровье|сопротивляемость|дальность|скорость|damage|health|resist|range|speed/.test(value) && !/получаем|входящ|по себе|противник|враг|incoming|enemy|taken|отрицательн/.test(value)) return up ? "buff" : "nerf";
  return "neutral";
}

export function isBalancePatch(patch: Patch): boolean {
  return patch.isPatch || /исправления (?:от|режима)|\b(?:hotfix|patch notes|gameplay update)\b/i.test(patch.titleRu || "") ||
    /\b(?:hotfix|patch notes|gameplay update|minor update)\b/i.test(patch.title);
}

export function buildJournal(patch: Patch, heroes: Hero[], items: Item[]): Journal {
  const html = patch.contentRu || patch.content || "";
  const lines = patchLines(html);
  const partial = /class=["'][^"']*(?:bbCodeBlock--unfurl|link--internal)[^"']*["']|>\s*Read more\s*</i.test(html);
  const groups: Journal["groups"] = { general: [], heroes: [], items: [] };
  const lookup = new Map<string, JournalEntity>();
  for (const hero of heroes) {
    const entity: JournalEntity = { name: hero.nameRu || hero.name, image: hero.iconSmall || hero.iconCard, href: "/heroes/" + heroSlug(hero) + "/", category: "heroes" };
    for (const name of [hero.name, hero.nameRu]) if (name) lookup.set(normalize(name), entity);
  }
  for (const item of items) {
    const entity: JournalEntity = { name: item.nameRu || item.name, image: item.shopImage || item.image, href: "/items/" + itemSlug(item) + "/", category: "items" };
    for (const name of [item.name, item.nameRu]) if (name && !lookup.has(normalize(name))) lookup.set(normalize(name), entity);
  }
  let section: JournalCategory | undefined;
  let count = 0;
  const highlights: string[] = [];
  if (isBalancePatch(patch)) for (const line of lines) {
    const header = sectionOf(line);
    if (header) { section = header; continue; }
    // Only explicit list entries are classified; prose, images and headings stay in full original.
    if (!/^(?:—|–|-|•)\s*/.test(line) || line.length < 5) continue;
    const text = line.replace(/^(?:—|–|-|•)\s*/, "").replace(/^(?:—|–|-|•)\s*/, "");
    const subject = text.match(/^([^:]{1,90}):\s*/)?.[1];
    const entity = subject ? lookup.get(normalize(subject)) : undefined;
    const category = entity?.category ?? section ?? (subject && /^«.+»$/.test(subject) ? "items" : "general");
    const label = entity?.name ?? (category !== "general" && subject ? subject.replace(/^«|»$/g,"") : category === "general" ? "Игровой процесс" : "Другие изменения");
    let group = groups[category].find(g => g.label === label);
    if (!group) { group = { label, entity, changes: [] }; groups[category].push(group); }
    group.changes.push({ text, tone: category === "general" ? (/исправлен|fixed\b/i.test(text) ? "fix" : "neutral") : changeTone(text) });
    count++;
    if (highlights.length < 3) highlights.push(text);
  }
  const excerpt = lines.filter(l => !sectionOf(l) && !/^(?:[-—–•]{1,}|read more|store\.steampowered\.com)$/i.test(l)).join(" ").replace(/^[-—–•]\s*/, "").slice(0, 230);
  return { groups, count, partial, excerpt, highlights };
}
