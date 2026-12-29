import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { isBrokerItem, displayItemName } from "../src/lib/broker-items";
import { itemsToPool, makeCtx, rollBuild, rerollOne, rng } from "../src/lib/buildroll";
import type { ItemRow } from "../src/lib/site";
const rows: ItemRow[] = JSON.parse(readFileSync(process.argv[2] ?? "public/api/items.json", "utf8")).items;
const broker = rows.filter(isBrokerItem);
assert.ok(broker.length > 0, "Use a catalog containing the 2026 Broker items");
const ids = new Set(broker.map(i => Number(i.id)));
assert.ok(broker.every(i => !displayItemName(i).startsWith("upgrade_")));
const pool = itemsToPool(rows);
assert.ok(pool.length > 100 && pool.every(i => !ids.has(i.id)));
let builds = 0;
for (const order of ["curve", "loose", "chaos"] as const)
  for (const invest of ["chaos", "even", "mono"] as const)
    for (let n = 0; n < 50; n++) {
      const r = rng(`${order}-${invest}-${n}`), ctx = makeCtx(pool);
      const picks = rollBuild(r, ctx, order, invest, 4);
      assert.equal(picks.length, 12);
      assert.ok(picks.every(i => !ids.has(i.id)));
      const next = rerollOne(r, ctx, picks, 0, order, invest);
      assert.ok(!next || !ids.has(next.id));
      builds++;
    }
console.log(`Broker: ${broker.length}, regular roulette: ${pool.length}. ${builds} builds + rerolls passed.`);
