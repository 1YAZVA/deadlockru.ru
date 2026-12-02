import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import type { ModRow, ModsResponse } from "@/lib/site";

export const dynamic = "force-dynamic";

/**
 * Каталог модов Deadlock с GameBanana (серверный режим).
 * В статической сборке для GitHub Pages этот роут удаляется, а ответ
 * заранее готовит scripts/export-data.mjs → public/api/mods.json.
 *
 * GameBanana API v11 не требует ключа, но отдаёт максимум 50 записей
 * на страницу. Поэтому сначала узнаём общее число модов, затем качаем
 * все страницы параллельно — это весь каталог (≈7 тыс. записей).
 * NSFW/устаревшие/скрытые записи выкидываем, ответ кэшируем на час.
 */

const GAME_ID = 20948;
const PER_PAGE = 50;
const MAX_PAGES = 250; // предохранитель: ~12 500 модов
const TTL = 60 * 60_000;
const ERROR_TTL = 5 * 60_000;
const UA = "DeadlockRU-portal/1.0 (+https://deadlockru.ru)";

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

async function fetchPage(page: number, attempt = 1): Promise<GbPage> {
  const url =
    `https://gamebanana.com/apiv11/Mod/Index?_nPage=${page}&_nPerpage=${PER_PAGE}` +
    `&_aFilters%5BGeneric_Game%5D=${GAME_ID}`;
  try {
    const res = await fetch(url, {
      cache: "no-store",
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) throw new Error(`GameBanana HTTP ${res.status}`);
    return (await res.json()) as GbPage;
  } catch (e) {
    if (attempt >= 3) throw e;
    await new Promise((r) => setTimeout(r, 1000 * attempt));
    return fetchPage(page, attempt + 1);
  }
}

async function loadAll(): Promise<ModsResponse> {
  const first = await fetchPage(1);
  const total = first._aMetadata?._nRecordCount ?? 0;
  if (!total) throw new Error("GameBanana не сообщил число модов");

  const pagesCount = Math.min(MAX_PAGES, Math.ceil(total / PER_PAGE));
  const pages = new Map<number, GbPage>([[1, first]]);
  const queue = Array.from({ length: pagesCount - 1 }, (_, i) => i + 2);
  let failed = 0;

  await Promise.all(
    Array.from({ length: 8 }, async () => {
      while (queue.length) {
        const page = queue.shift();
        if (page === undefined) break;
        try {
          pages.set(page, await fetchPage(page));
        } catch {
          failed++;
        }
      }
    })
  );
  if (failed > 0) throw new Error(`GameBanana: не загрузилось страниц — ${failed}`);

  const seen = new Set<number>();
  const mods: ModRow[] = [];
  for (let page = 1; page <= pagesCount; page++) {
    for (const raw of pages.get(page)?._aRecords ?? []) {
      if (seen.has(raw._idRow)) continue;
      seen.add(raw._idRow);
      const mod = normalize(raw);
      if (mod) mods.push(mod);
    }
  }

  return {
    mods,
    total,
    scanned: seen.size,
    updatedAt: new Date().toISOString(),
    source: "gamebanana",
  };
}

let cache: { at: number; data: ModsResponse } | null = null;
let lastError: { at: number; data: ModsResponse } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL) {
    return NextResponse.json(cache.data);
  }
  if (lastError && Date.now() - lastError.at < ERROR_TTL) {
    return NextResponse.json(lastError.data);
  }

  try {
    const data = await loadAll();
    cache = { at: Date.now(), data };
    lastError = null;
    return NextResponse.json(data);
  } catch (e) {
    // снапшот из репозитория — лучше, чем пустой каталог
    try {
      const raw = await readFile(path.join(process.cwd(), "data", "mods.json"), "utf8");
      const snapshot = JSON.parse(raw) as ModsResponse;
      if (snapshot?.mods?.length) {
        lastError = { at: Date.now(), data: snapshot };
        return NextResponse.json(snapshot);
      }
    } catch {
      /* снапшота нет — отдаём пустой каталог */
    }
    const data: ModsResponse = {
      mods: [],
      total: 0,
      scanned: 0,
      updatedAt: new Date().toISOString(),
      source: "gamebanana",
    };
    lastError = { at: Date.now(), data };
    return NextResponse.json({
      ...data,
      error: e instanceof Error ? e.message : "GameBanana недоступен",
    });
  }
}
