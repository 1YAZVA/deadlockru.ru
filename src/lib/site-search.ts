/** Compact local search index shared by the search UI and build-time generator. */
export const SITE_SEARCH_VERSION = 1;
export type SearchKind = "hero" | "item" | "patch";
export type SearchFilter = SearchKind | "all";
export type SearchEntry = {
  kind: SearchKind;
  href: string;
  title: string;
  /** Alternate display language, searchable with the same priority as title. */
  alternate?: string;
  detail?: string;
  /** Extra keywords, not displayed (dates/categories/local aliases). */
  terms?: string[];
  /** Local mirrored image only; never fetch a third-party image for search. */
  image?: string;
};
export type SearchIndex = { version: typeof SITE_SEARCH_VERSION; entries: SearchEntry[] };

export const SEARCH_KIND_LABELS: Record<SearchKind, string> = {
  hero: "Герой", item: "Предмет", patch: "Обновление",
};

export function normalizeSearch(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase("ru-RU").replace(/ё/g, "е")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

/** The index is intentionally tiny (<100 KiB for the current catalog). Rank exact names
 * before prefixes, words and substrings; preserve the build order for ties (newest patches first). */
export function findSiteSearch(entries: SearchEntry[], query: string, filter: SearchFilter = "all", limit = 12): SearchEntry[] {
  const raw = normalizeSearch(query);
  if (!raw) return [];
  const tokens = raw.split(" ");
  const significant = tokens.filter(word => word !== "deadlock" && word !== "дедлок");
  const words = significant.length ? significant : tokens;
  const normalized = words.join(" ");
  const result: { entry: SearchEntry; score: number; index: number }[] = [];
  entries.forEach((entry, index) => {
    if (filter !== "all" && entry.kind !== filter) return;
    const names = [entry.title, entry.alternate ?? ""].map(normalizeSearch).filter(Boolean);
    const extras = [entry.detail ?? "", ...(entry.terms ?? [])].map(normalizeSearch).filter(Boolean);
    const fields = [...names, ...extras];
    const flat = fields.join(" ");
    if (!words.every(word => flat.includes(word))) return;
    let score = 0;
    if (names.some(name => name === normalized)) score = 130;
    else if (names.some(name => name.startsWith(normalized))) score = 110;
    else if (names.some(name => name.split(" ").some(word => word === normalized))) score = 95;
    else if (names.some(name => name.includes(normalized))) score = 85;
    else if (extras.some(extra => extra === normalized)) score = 70;
    else if (extras.some(extra => extra.startsWith(normalized))) score = 60;
    score += words.reduce((sum, word) => sum + (names.some(name => name.split(" ").some(part => part.startsWith(word))) ? 4 : names.some(name => name.includes(word)) ? 2 : 1), 0);
    result.push({ entry, score, index });
  });
  return result.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, limit).map(result => result.entry);
}

/** Guard against a missing or outdated export/invalid URLs before exposing links. */
export function parseSearchIndex(data: unknown): SearchIndex {
  if (!data || typeof data !== "object") throw new Error("Invalid search index");
  const index = data as Partial<SearchIndex>;
  if (index.version !== SITE_SEARCH_VERSION || !Array.isArray(index.entries)) throw new Error("Invalid search index");
  const routes: Record<SearchKind, string> = { hero: "heroes", item: "items", patch: "patches" };
  for (const entry of index.entries) {
    if (!entry || !["hero", "item", "patch"].includes(entry.kind) || typeof entry.href !== "string" ||
      typeof entry.title !== "string" || !entry.title ||
      !new RegExp(`^/${routes[entry.kind]}/[a-z0-9-]+/$`).test(entry.href) ||
      (entry.alternate !== undefined && typeof entry.alternate !== "string") ||
      (entry.detail !== undefined && typeof entry.detail !== "string") ||
      (entry.terms !== undefined && (!Array.isArray(entry.terms) || entry.terms.some(term => typeof term !== "string"))) ||
      (entry.image !== undefined && (typeof entry.image !== "string" || !entry.image.startsWith("/img-mirror/")))) {
      throw new Error("Invalid search entry");
    }
  }
  return index as SearchIndex;
}
