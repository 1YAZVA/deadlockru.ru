import { readFileSync } from "node:fs";
import path from "node:path";
import type { HeroRow, ItemRow, MetaResponse, StateData } from "@/lib/site";
import type { TabKey } from "@/components/site/header";

export type PortalSnapshot = { state: StateData | null; heroes: HeroRow[]; items: ItemRow[]; meta: MetaResponse | null };
function snapshot<T>(name: string): T | null {
  try { return JSON.parse(readFileSync(path.join(process.cwd(), "public", "api", name + ".json"), "utf8")) as T; }
  catch { return null; }
}
export function getPortalSnapshot(tab: TabKey = "home"): PortalSnapshot {
  return {
    state: snapshot<StateData>("state"),
    heroes: snapshot<{heroes: HeroRow[]}>("heroes")?.heroes ?? [],
    items: tab === "tools" || tab === "items" ? snapshot<{items: ItemRow[]}>("items")?.items ?? [] : [],
    meta: ["home", "meta", "tools"].includes(tab) ? snapshot<MetaResponse>("meta") : null,
  };
}
