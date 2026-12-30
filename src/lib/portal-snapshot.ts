import { readFileSync } from "node:fs";
import path from "node:path";
import type { HeroRow, ItemRow, MetaResponse, StateData } from "@/lib/site";
import type { TabKey } from "@/components/site/header";

export type PortalSnapshot = { state: StateData | null; heroes: HeroRow[]; items: ItemRow[]; meta: MetaResponse | null; compactHeroes?: boolean };
function snapshot<T>(name: string): T | null {
  try { return JSON.parse(readFileSync(path.join(process.cwd(), "public", "api", name + ".json"), "utf8")) as T; }
  catch { return null; }
}
export function getPortalSnapshot(tab: TabKey = "home"): PortalSnapshot {
  const heroes = snapshot<{heroes: HeroRow[]}>("heroes")?.heroes ?? [];
  // Таблица уровней каждого героя нужна калькулятору, но не витрине и рулетке.
  // Не сериализуем большой массив дважды в HTML главной; legacy hash-вкладки
  // при переходе получат полные данные, а отдельные страницы героев — как прежде.
  const compactHeroes = tab === "home" && heroes.length > 0;
  return {
    compactHeroes,
    state: snapshot<StateData>("state"),
    heroes: compactHeroes ? heroes.map(({ levelInfo: _levelInfo, ...hero }) => hero) : heroes,
    items: tab === "tools" || tab === "items" ? snapshot<{items: ItemRow[]}>("items")?.items ?? [] : [],
    meta: ["home", "meta", "tools"].includes(tab) ? snapshot<MetaResponse>("meta") : null,
  };
}
