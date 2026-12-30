import assert from "node:assert/strict";
import { abilityName, abilityParagraphs, heroAbilities, heroPopularItems } from "../src/app/heroes/hero-content";
import { getHeroDetail, getHeroes, getItems, type HeroAbility, type HeroDetail, type Item } from "../src/lib/pages-data";
import { isBrokerItem } from "../src/lib/broker-items";
import { itemSlug } from "../src/lib/slugs";

const base: HeroAbility = {
  name: "Ability", nameRu: "Умение", className: "ability_test", abilityType: "signature", image: "",
  description: "English text", descriptionRu: 'Герой {s:hero_name} наносит <svg><path d="x"/></svg> урон.<br>Вторая строка.',
};
const detail = (extra: NonNullable<HeroDetail["extra"]>): HeroDetail => ({ extra });
assert.deepEqual(heroAbilities(null), []);
assert.deepEqual(heroAbilities(detail({ abilities: [base, base, { ...base, className: "innate", abilityType: "innate" }, { ...base, className: "melee", abilityType: "melee" }] })), [base]);
assert.equal(abilityName(base), "Умение");
assert.equal(abilityName({ ...base, nameRu: "ability_test" }), "Ability");
assert.deepEqual(abilityParagraphs(base, "Плющик"), ["Герой Плющик наносит урон.", "Вторая строка."]);
assert.deepEqual(abilityParagraphs({ ...base, descriptionRu: "" }, "Плющик"), ["English text"]);

const item: Item = { id: "42", name: "Test", className: "test", type: "upgrade", slotType: "weapon", tier: 1, cost: 800, description: "", image: "", shopImage: "", props: [], stat: null, isActive: false };
const pick = { itemId: item.id, matches: 300, winRate: 45 };
const broker: Item = { ...item, id: "55", name: "Gift", className: "upgrade_yule_log" };
const selected = heroPopularItems(detail({ topItems: [pick, { ...pick, matches: 800 }, { ...pick, itemId: "missing" }, { ...pick, matches: 50 }, { ...pick, itemId: broker.id, matches: 1200 }] }), [item, broker]);
assert.equal(selected.length, 1);
assert.equal(selected[0].pick.matches, 800);

// CI/build exports already supply this data; assertions also exercise real data when present.
const heroes = getHeroes();
const items = getItems();
let powers = 0, links = 0;
for (const hero of heroes) {
  const data = getHeroDetail(hero.id);
  for (const ability of heroAbilities(data)) {
    assert.ok(abilityName(ability));
    assert.ok(!["innate", "melee"].includes(ability.abilityType));
    assert.ok(abilityParagraphs(ability, hero.name).every((p) => !p.includes("{s:hero_name}")));
    powers++;
  }
  for (const {item, pick} of heroPopularItems(data, items)) {
    assert.ok(itemSlug(item));
    assert.ok(!isBrokerItem(item));
    assert.ok(pick.matches >= 100 && pick.winRate >= 0 && pick.winRate <= 100);
    links++;
  }
}
console.log(`Hero SEO regression OK: synthetic cases; ${heroes.length} exported heroes, ${powers} real powers, ${links} canonical item links.`);
