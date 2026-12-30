import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { findSiteSearch, parseSearchIndex, normalizeSearch, type SearchEntry } from "../src/lib/site-search";
import { getHeroes, getItems, getPatches } from "../src/lib/pages-data";
import { heroSlug, itemSlug, patchSlug } from "../src/lib/slugs";

const entries = parseSearchIndex(JSON.parse(readFileSync("public/api/site-search.json", "utf8"))).entries;
// Exact same URLs as all of the pre-rendered routes, not the old /data/ snapshots.
const expected = new Set([
  ...getHeroes().map(hero => `/heroes/${heroSlug(hero)}/`),
  ...getItems().map(item => `/items/${itemSlug(item)}/`),
  ...getPatches().map(patch => `/patches/${patchSlug(patch)}/`),
]);
assert.ok(expected.size > 200, "Generate the actual snapshots + index first");
assert.equal(entries.length, expected.size);
for (const entry of entries) assert.ok(expected.delete(entry.href), `Unknown or duplicate URL: ${entry.href}`);
assert.equal(expected.size, 0);
for (const [query, slug] of [["Айви", "ivy"], ["Шив", "shiv"], ["Хейз", "haze"], ["Севен", "seven"], ["Талон", "grey-talon"]]) {
  const match = findSiteSearch(entries, query, "hero")[0];
  assert.equal(match?.href, `/heroes/${slug}/`, query);
}
const fixture: SearchEntry[] = [
  { kind: "hero", href: "/heroes/hero-a/", title: "Виктор", alternate: "Victor" },
  { kind: "item", href: "/items/item-a-123/", title: "Увеличенный магазин", alternate: "Extended Magazine" },
  { kind: "item", href: "/items/item-a-plus-124/", title: "Увеличенный магазин II", alternate: "Extended Magazine II" },
  { kind: "patch", href: "/patches/123/", title: "Исправления режима", detail: "19 декабря 2026 г.", terms: ["патч", "19.12.2026", "2026-12-19"] },
  { kind: "patch", href: "/patches/124/", title: "Предыдущее обновление", terms: ["патч"] },
];
assert.equal(normalizeSearch("  ЁЛКА — 19.12.2026 "), "елка 19 12 2026");
for (const query of ["Виктор", "ViCtOr", " Victor ", "deadlock victor"]) assert.equal(findSiteSearch(fixture, query)[0]?.href, "/heroes/hero-a/");
for (const query of ["Увеличенный магазин", "Extended Magazine", "увел магаз"]) assert.equal(findSiteSearch(fixture, query)[0]?.href, "/items/item-a-123/");
for (const query of ["19.12.2026", "19 декабря", "патч 2026-12-19", "deadlock патч 19 декабря"]) assert.equal(findSiteSearch(fixture, query, "patch")[0]?.href, "/patches/123/");
assert.deepEqual(findSiteSearch(fixture, "патч").map(entry => entry.href), ["/patches/123/", "/patches/124/"]);
assert.equal(findSiteSearch(fixture, "Виктор", "item").length, 0);
assert.equal(findSiteSearch(fixture, "магазин", "item", 1).length, 1);
assert.equal(findSiteSearch(fixture, "???").length, 0);
assert.equal(findSiteSearch(fixture, "!nothing matches!").length, 0);
assert.throws(() => parseSearchIndex({ version: 1, entries: [{ kind: "hero", href: "https://external.invalid/", title: "x" }] }));
assert.throws(() => parseSearchIndex({ version: 1, entries: [{ kind: "hero", href: "/hero/hero-a/", title: "x" }] }));
console.log(`PASS: ${entries.length} canonical search paths, RU/EN exact/prefix/date/filters/ordering and invalid URLs`);
