import { REMOTE_API } from "@/lib/site";

/**
 * Живой онлайн Steam для статической версии сайта.
 *
 * GitHub Pages не умеет отдавать «сейчас»: state.json пересобирается только
 * при деплое (раз в несколько часов), поэтому счётчик в шапке застывал.
 * Здесь три источника по убыванию свежести:
 *   1) Яндекс-функция ?path=/api/online — настоящий запрос к Steam (после
 *      обновления функции; работает даже когда компьютер выключен);
 *   2) data/live.json в ветке `live` — снапшот, который обновляет сторож
 *      на компьютере каждые 5 минут;
 *   3) data/live.json в main — резервный снапшот от GitHub Actions.
 * Берём самый свежий ответ, а если все молчат — оставляем state.json.
 */

export type LiveOnline = { count: number; at: string; peak?: number | null };

const LIVE_BRANCH =
  "https://raw.githubusercontent.com/1YAZVA/deadlockru.ru/live/data/live.json";
const LIVE_MAIN =
  "https://raw.githubusercontent.com/1YAZVA/deadlockru.ru/main/data/live.json";
/** Steam обновляет график примерно раз в 5 минут. */
const FRESH_MS = 5 * 60_000;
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

async function readJson(url: string): Promise<LiveOnline | null> {
  try {
    const res = await fetch(`${url}?t=${Date.now()}`, {
      cache: "no-store",
      signal: timeoutSignal(REQUEST_MS),
    });
    if (!res.ok) return null;
    return norm(await res.json());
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
  const [branch, main] = await Promise.all([readJson(LIVE_BRANCH), readJson(LIVE_MAIN)]);
  const snapshot = newest([branch, main]);

  // Свежий снапшот (или совсем свежий main) — функцию не беспокоим.
  if (snapshot && Date.now() - ms(snapshot) < FRESH_MS) return snapshot;

  const live = await viaFunction();
  return newest([live, snapshot]);
}
