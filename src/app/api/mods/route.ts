import { NextResponse } from "next/server";
import type { ModRow, ModsResponse } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Каталог модов Deadlock с GameBanana (серверный режим).
 * В статической сборке для GitHub Pages этот роут удаляется, а ответ
 * заранее готовит scripts/export-data.mjs → public/api/mods.json.
 *
 * GameBanana API v11 не требует ключа. Берём ленту модов (14 страниц по 15
 * записей — свежая выборка), выкидываем NSFW/скрытые и кэшируем на полчаса.
 */

const GAME_ID = 20948;
const PAGES = 14;
const TTL = 30 * 60_000;

type GbImage = { _sBaseUrl?: string; _sFile?: string; _sFile530?: string };
type GbRecord = {
  _idRow: number;
  _sName?: string;
  _sProfileUrl?: string;
  _aSubmitter?: { _sName?: string };
  _aRootCategory?: { _sName?: string };
  _aSubCategory?: { _sName?: string };
  _aPreviewMedia?: { _aImages?: GbImage[] };
  _bHasContentRatings?: boolean;
  _bIsObsolete?: boolean;
  _sInitialVisibility?: string;
  _nLikeCount?: number;
  _nViewCount?: number;
  _tsDateAdded?: number;
  _tsDateModified?: number;
  _tsDateUpdated?: number;
};

type GbPage = { _aRecords?: GbRecord[]; _aMetadata?: { _nRecordCount?: number } };

const toIso = (ts?: number) => (ts ? new Date(ts * 1000).toISOString() : new Date(0).toISOString());

function normalize(m: GbRecord): ModRow | null {
  if (!m._idRow || !m._sName || !m._sProfileUrl) return null;
  // NSFW и записи с предупреждением о контенте в каталог не берём
  if (m._bHasContentRatings) return null;
  if (m._bIsObsolete) return null;
  if (m._sInitialVisibility && m._sInitialVisibility !== "show") return null;

  const img = m._aPreviewMedia?._aImages?.[0];
  const file = img?._sFile530 || img?._sFile;
  const thumb = img?._sBaseUrl && file ? `${img._sBaseUrl}/${file}` : "";

  return {
    id: m._idRow,
    name: m._sName,
    url: m._sProfileUrl,
    thumb,
    author: m._aSubmitter?._sName ?? "",
    category: m._aRootCategory?._sName ?? "Other/Misc",
    subcategory: m._aSubCategory?._sName,
    likes: m._nLikeCount ?? 0,
    views: m._nViewCount ?? 0,
    createdAt: toIso(m._tsDateAdded),
    updatedAt: toIso(m._tsDateModified ?? m._tsDateUpdated ?? m._tsDateAdded),
  };
}

async function fetchPage(page: number): Promise<GbPage> {
  const url =
    `https://gamebanana.com/apiv11/Game/${GAME_ID}/Subfeed?_nPage=${page}` +
    `&_csvModelInclusions=Mod`;
  const res = await fetch(url, {
    cache: "no-store",
    headers: { "User-Agent": "DeadlockRU-portal/1.0 (+https://deadlockru.ru)" },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`GameBanana HTTP ${res.status}`);
  return (await res.json()) as GbPage;
}

let cache: { at: number; data: ModsResponse } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) {
    return NextResponse.json(cache.data);
  }

  try {
    const pages = await Promise.all(Array.from({ length: PAGES }, (_, i) => fetchPage(i + 1)));
    const seen = new Set<number>();
    const mods: ModRow[] = [];
    let total = 0;

    for (const p of pages) {
      total = Math.max(total, p._aMetadata?._nRecordCount ?? 0);
      for (const raw of p._aRecords ?? []) {
        if (seen.has(raw._idRow)) continue;
        seen.add(raw._idRow);
        const mod = normalize(raw);
        if (mod) mods.push(mod);
      }
    }

    const data: ModsResponse = {
      mods,
      total,
      scanned: seen.size,
      updatedAt: new Date().toISOString(),
      source: "gamebanana",
    };
    cache = { at: Date.now(), data };
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({
      mods: [],
      total: 0,
      scanned: 0,
      updatedAt: new Date().toISOString(),
      source: "gamebanana",
      error: e instanceof Error ? e.message : "GameBanana недоступен",
    });
  }
}
