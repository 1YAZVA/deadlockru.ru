/** Build a small lazy-loaded search index from the exact same snapshots/slug
 * functions as the pre-rendered canonical pages. Invoke AFTER image mirroring. */
import { readFileSync, writeFileSync, renameSync } from "node:fs";
import path from "node:path";
import type { Hero, Item, Patch } from "../src/lib/pages-data";
import { heroSlug, itemSlug, patchSlug } from "../src/lib/slugs";
import { displayItemName, displayItemRussianName, isBrokerItem } from "../src/lib/broker-items";
import { SITE_SEARCH_VERSION, parseSearchIndex, type SearchEntry } from "../src/lib/site-search";

const ROOT = path.join(process.cwd(), "public", "api");
const read = <T>(name: string): T => JSON.parse(readFileSync(path.join(ROOT, name), "utf8")) as T;
const text = (value: string | null | undefined) => typeof value === "string" ? value.trim() : "";
const localImage = (...paths: (string | undefined)[]) => paths.find(p => p?.startsWith("/img-mirror/"));
const labels = (original: string, ru?: string | null) => {
  const en = text(original), translated = text(ru);
  return translated && translated !== en && !/^(?:upgrade|hero)_/i.test(translated)
    ? { title: translated, alternate: en } : { title: en || translated };
};
const SLOT: Record<string, string> = { weapon: "Оружие", spirit: "Спиритизм", vitality: "Живучесть" };
// Распространённые транскрипции английских имён, когда официальная
// русская локализация называет героя иначе. Не заменяем ими название игры.
const HERO_ALIASES: Record<number, string[]> = {
  2: ["Севен", "Сэвен"], 7: ["Рейф", "Рэйф", "Врейс", "Врайт"],
  13: ["Хейз", "Хэйз"], 17: ["Грей Талон", "Грэй Талон", "Талон"],
  18: ["Мо и Крилл", "Мо и Криль", "Мо Крилл"], 19: ["Шив"],
  20: ["Айви", "Иви"], 25: ["Варден", "Уорден"], 31: ["Лэш", "Леш", "Лаш"],
  50: ["Покет", "Поккет"], 58: ["Вайпер", "Вайпэр"], 64: ["Дрифтер"],
  69: ["Дормен", "Дурман", "Дорман"], 77: ["Аполло"], 78: ["Дэдмен Дэнни", "Дедмен Денни", "Дэнни"],
  79: ["Рем", "Рэм"], 84: ["Рат Кинг", "Рэт Кинг"],
  87: ["Нёрс Хэрроу", "Нерс Харроу", "Хэрроу"], 88: ["Баба"],
};

const heroes = read<{ heroes: Hero[] }>("heroes.json").heroes.filter(h => h && h.id != null);
const items = read<{ items: Item[] }>("items.json").items.filter(i => i && i.id);
const patches = read<{ items: Patch[] }>("patches.json").items.filter(p => p && p.id);

const entries: SearchEntry[] = [
  ...heroes.map((hero): SearchEntry => ({
    kind: "hero", href: `/heroes/${heroSlug(hero)}/`,
    ...labels(hero.name, hero.nameRu),
    terms: ["герой", "герои", "hero", "heroes", ...(HERO_ALIASES[hero.id] ?? [])],
    image: localImage(hero.iconSmall, hero.iconCard),
  })),
  ...items.map((item): SearchEntry => ({
    kind: "item", href: `/items/${itemSlug(item)}/`,
    ...labels(displayItemName(item), displayItemRussianName(item)),
    detail: [SLOT[item.slotType], item.tier ? `Тир ${item.tier}` : "", isBrokerItem(item) ? "Предмет Дельца" : ""].filter(Boolean).join(" · "),
    terms: ["предмет", "предметы", "item", "items", ...(isBrokerItem(item) ? ["broker", "делец", "предметы дельца"] : [])],
    image: localImage(item.shopImage, item.image),
  })),
  ...[...patches].sort((a, b) => String(b.pubDate).localeCompare(String(a.pubDate))).map((patch): SearchEntry => {
    const iso = String(patch.pubDate ?? "").slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    const date = new Date(patch.pubDate);
    const detail = Number.isFinite(date.getTime()) ? date.toLocaleDateString("ru-RU", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" }) : iso;
    return {
      kind: "patch", href: `/patches/${patchSlug(patch)}/`,
      ...labels(patch.title, patch.titleRu), detail,
      terms: ["патч", "патчи", "обновление", "обновления", "update", "patch", "новости", "news", iso,
        ...(match ? [`${match[3]}.${match[2]}.${match[1]}`, `${Number(match[3])}.${Number(match[2])}.${match[1]}`] : [])],
    };
  }),
];
const parsed = parseSearchIndex({ version: SITE_SEARCH_VERSION, entries });
if (new Set(parsed.entries.map(entry => entry.href)).size !== entries.length) throw new Error("Duplicate URL in search index");
const payload = JSON.stringify(parsed);
const file = path.join(ROOT, "site-search.json");
writeFileSync(file + ".tmp", payload);
renameSync(file + ".tmp", file);
console.log(`  ✓ site-search.json: ${heroes.length} героев, ${items.length} предметов, ${patches.length} обновлений (${Math.round(Buffer.byteLength(payload) / 1024)} КБ)`);
