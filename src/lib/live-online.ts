import { REMOTE_API } from "@/lib/site";

/**
 * Живой онлайн Steam для статической версии сайта.
 *
 * GitHub Pages не умеет отдавать «сейчас»: state.json пересобирается только
 * при деплое (раз в несколько часов), поэтому счётчик в шапке застывал.
 * Здесь несколько источников по убыванию свежести:
 *   1) data/live.json в ветке `live` через raw.githubusercontent.com — быстро
 *      и без лимитов, но CDN держит копию до 5 минут;
 *   2) тот же файл через GitHub Contents API — всегда точный (кэш 60 с),
 *      дёргаем только когда raw-копия устарела, чтобы не тратить лимит 60/час;
 *   3) Яндекс-функция ?path=/api/online — настоящий запрос к Steam (после
 *      обновления функции; работает даже когда компьютер выключен);
 *   4) data/live.json в main — резервный снапшот от GitHub Actions.
 * Берём самый свежий ответ, а если все молчат — оставляем state.json.
 */

export type LiveOnline = { count: number; at: string; peak?: number | null };

const LIVE_RAW =
  "https://raw.githubusercontent.com/1YAZVA/deadlockru.ru/live/data/live.json";
const MAIN_RAW =
  "https://raw.githubusercontent.com/1YAZVA/deadlockru.ru/main/data/live.json";
const LIVE_API =
  "https://api.github.com/repos/1YAZVA/deadlockru.ru/contents/data/live.json?ref=live";
/** Ниже этого возраста снапшот считаем свежим и лишние запросы не делаем.
 *  Сторож пишет раз в 5 минут, поэтому 8 минут — это «ровно один пропуск». */
const FRESH_MS = 8 * 60_000;
/** После этого возраста даже резервную функцию пора спрашивать. */
const STALE_MS = 20 * 60_000;
const REQUEST_MS = 8_000;

function timeoutSignal(ms: number): AbortSignal {
  const ctrl = new AbortController();
  setTimeout(() => ctrl.abort(), ms);
  return ctrl.signal;
}

/** Понимает и наш live.json ({live, peak, updated}), и ответ функции ({count, at}). */
function norm(raw: unknown): LiveOnline | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const count = Number(o.live ?? o.count);
  const atRaw = String(o.updated ?? o.at ?? "");
  const at = new Date(atRaw);
  if (!Number.isFinite(count) || count <= 0 || !Number.isFinite(at.getTime())) return null;
  const peak = Number(o.peak);
  return {
    count,
    at: at.toISOString(),
    peak: Number.isFinite(peak) && peak > 0 ? peak : null,
  };
}

function ms(online: LiveOnline): number {
  return new Date(online.at).getTime();
}

function newest(list: (LiveOnline | null)[]): LiveOnline | null {
  let best: LiveOnline | null = null;
  for (const item of list) {
    if (item && (!best || ms(item) > ms(best))) best = item;
  }
  return best;
}

async function readJson(url: string, headers?: Record<string, string>): Promise<LiveOnline | null> {
  try {
    const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, {
      cache: "no-store",
      headers,
      signal: timeoutSignal(REQUEST_MS),
    });
    if (!res.ok) return null;
    return norm(await res.json());
  } catch {
    return null;
  }
}

/** Точная копия из ветки live (без CDN-задержки raw-домена). */
async function viaContentsApi(): Promise<LiveOnline | null> {
  try {
    const res = await fetch(`${LIVE_API}&t=${Date.now()}`, {
      cache: "no-store",
      headers: { Accept: "application/vnd.github.raw" },
      signal: timeoutSignal(REQUEST_MS),
    });
    if (!res.ok) return null;
    return norm(JSON.parse(await res.text()));
  } catch {
    return null;
  }
}

/** Поддерживает ли задеплоенная Яндекс-функция /api/online (после обновления). */
let fnSupport: "unknown" | "yes" | "no" = "unknown";

async function viaFunction(): Promise<LiveOnline | null> {
  if (!REMOTE_API || fnSupport === "no") return null;
  try {
    const res = await fetch(
      `${REMOTE_API}?path=${encodeURIComponent("/api/online")}&t=${Date.now()}`,
      { cache: "no-store", signal: timeoutSignal(REQUEST_MS) }
    );
    if (res.ok) {
      const live = norm(await res.json());
      if (live) {
        fnSupport = "yes";
        return live;
      }
    } else if (res.status === 404) {
      // старая версия функции: больше не дёргаем её в этой вкладке
      fnSupport = "no";
    }
  } catch {
    // сеть моргнула — попробуем в следующий раз
  }
  return null;
}

export async function fetchLiveOnline(): Promise<LiveOnline | null> {
  const [branch, main] = await Promise.all([readJson(LIVE_RAW), readJson(MAIN_RAW)]);
  const snapshot = newest([branch, main]);

  // Свежий снапшот — лишние запросы не нужны.
  if (snapshot && Date.now() - ms(snapshot) < FRESH_MS) return snapshot;

  // Точная копия из ветки live (обходит CDN-задержку raw-домена).
  const exact = await viaContentsApi();
  if (exact && Date.now() - ms(exact) < FRESH_MS) return exact;

  // GitHub отдаёт данные, пусть и не первой свежести: показываем их со
  // временем в шапке. Функцию Яндекса беспокоим только если данные совсем
  // протухли (сторож неделю не запускался) или GitHub недоступен — иначе
  // старая версия функции без /api/online сыпала 404 в консоль.
  const best = newest([exact, snapshot]);
  if (best && Date.now() - ms(best) < STALE_MS) return best;

  const live = await viaFunction();
  return newest([live, best]);
}
