export type CounterMatch = { enemyHeroId: number; matches: number; winRate: number };
export type CounterMode = "all-enemies" | "same-lane";
export const MIN_COUNTER_MATCHES = 100;
export type CounterRecord = {
  rows: CounterMatch[];
  completeSnapshot: boolean;
  mode: CounterMode;
  syncedAt: string | null;
  days: number;
};

function isMatch(value: unknown): value is CounterMatch {
  if (!value || typeof value !== "object") return false;
  const r = value as CounterMatch;
  return Number.isInteger(r.enemyHeroId) && Number.isInteger(r.matches) &&
    r.matches >= MIN_COUNTER_MATCHES && Number.isFinite(r.winRate) && r.winRate >= 0 && r.winRate <= 100;
}

export function parseCounterRecord(value: unknown): CounterRecord | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as { all?: unknown; hardest?: unknown; easiest?: unknown; mode?: unknown; syncedAt?: unknown; days?: unknown };
  const full = Array.isArray(v.all);
  const candidates = full ? v.all as unknown[] : [
    ...(Array.isArray(v.hardest) ? v.hardest : []),
    ...(Array.isArray(v.easiest) ? v.easiest : []),
  ];
  const rows = new Map<number, CounterMatch>();
  for (const match of candidates.filter(isMatch)) {
    const old = rows.get(match.enemyHeroId);
    if (!old || match.matches > old.matches) rows.set(match.enemyHeroId, match);
  }
  if (!rows.size) return null;
  return {
    rows: [...rows.values()],
    completeSnapshot: full,
    mode: v.mode === "all-enemies" ? "all-enemies" : "same-lane",
    syncedAt: typeof v.syncedAt === "string" && Number.isFinite(Date.parse(v.syncedAt)) ? v.syncedAt : null,
    days: typeof v.days === "number" && Number.isFinite(v.days) && v.days > 0 ? v.days : 30,
  };
}

export type CounterPair = CounterMatch & { opponentId: number; sourceMode: CounterMode };
export type CounterRating = {
  heroId: number;
  pairs: CounterPair[];
  coverage: number;
  mean: number | null;
  worst: number | null;
  complete: boolean;
  mixedMode: boolean;
};

/**
 * The API row is the selected enemy's own match win rate. In the same historical
 * matchup the other team's win rate is its complement. Missing rows stay missing.
 * Each selected opponent receives the same weight (one match may appear in multiple pair samples).
 */
export function rankCounterpicks(
  heroIds: readonly number[],
  enemyIds: readonly number[],
  records: ReadonlyMap<number, CounterRecord>,
  sort: "average" | "worst" = "average",
): CounterRating[] {
  const selected = [...new Set(enemyIds)];
  if (!selected.length) return [];
  const byEnemy = new Map(selected.map(id => [id, new Map((records.get(id)?.rows ?? []).map(row => [row.enemyHeroId, row]))]));
  const ratings: CounterRating[] = [];
  for (const heroId of [...new Set(heroIds)]) {
    if (selected.includes(heroId)) continue;
    const pairs: CounterPair[] = [];
    for (const enemyId of selected) {
      const match = byEnemy.get(enemyId)?.get(heroId);
      const record = records.get(enemyId);
      if (match && record && isMatch(match)) {
        pairs.push({ ...match, enemyHeroId: enemyId, opponentId: enemyId, winRate: 100 - match.winRate, sourceMode: record.mode });
      }
    }
    const mixedMode = new Set(pairs.map(p => p.sourceMode)).size > 1;
    const comparable = pairs.length > 0 && !mixedMode;
    const mean = comparable ? pairs.reduce((sum, p) => sum + p.winRate, 0) / pairs.length : null;
    const worst = comparable ? Math.min(...pairs.map(p => p.winRate)) : null;
    ratings.push({ heroId, pairs, coverage: pairs.length, mean, worst, complete: pairs.length === selected.length && comparable, mixedMode });
  }
  return ratings.sort((a, b) => Number(b.complete) - Number(a.complete) ||
    b.coverage - a.coverage ||
    ((sort === "worst" ? b.worst : b.mean) ?? -1) - ((sort === "worst" ? a.worst : a.mean) ?? -1) ||
    (b.worst ?? -1) - (a.worst ?? -1) || a.heroId - b.heroId);
}
