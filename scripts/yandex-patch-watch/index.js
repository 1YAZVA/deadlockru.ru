/**
 * Yandex Cloud Function: сторож новых патчей Deadlock.
 *
 * Таймер раз в 5 минут вызывает функцию. Она смотрит, появился ли новый пост
 * в deadlock-api или в RSS Steam, и если да — запускает деплой сайта через
 * GitHub API. Деплой синкает и переводит патч, после него telegram-бот
 * отправляет пост в канал.
 *
 * Переменные окружения функции:
 *   GH_TOKEN — токен GitHub с правами Actions: write и Contents: read
 *   REPO     — 1YAZVA/deadlockru.ru (по умолчанию)
 *
 * Точка входа: index.handler
 */
const GH = "https://api.github.com";
const API = "https://api.deadlock-api.com";
const REPO = process.env.REPO || "1YAZVA/deadlockru.ru";
const TOKEN = (process.env.GH_TOKEN || "").trim();
/** Посты старше этого срока не считаем новыми. */
const MAX_AGE_DAYS = 7;
/** Не запускаем деплой, если он уже идёт или стартовал меньше N минут назад. */
const QUIET_MS = 10 * 60_000;

const log = (...args) => console.log(new Date().toISOString(), ...args);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ghJson(url, init = {}, tries = 2) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        ...init,
        headers: {
          Authorization: `Bearer ${TOKEN}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "deadlockru-yc-watch",
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(25_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (i < tries - 1) await sleep(1500);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function fetchText(url, timeout = 20_000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "deadlockru-yc-watch" },
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

async function loadPosted() {
  const data = await ghJson(`${GH}/repos/${REPO}/contents/data/telegram-posted.json?ref=main`);
  const json = JSON.parse(Buffer.from(data.content, "base64").toString("utf8"));
  return new Set((json.posted ?? []).map(String));
}

async function loadApi() {
  const [v2, v1] = await Promise.all([
    fetch(`${API}/v2/patches`, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.json() : [])),
    fetch(`${API}/v1/patches`, { signal: AbortSignal.timeout(20_000) }).then((r) => (r.ok ? r.json() : [])),
  ]);
  const out = [];
  for (const p of [...(Array.isArray(v2) ? v2 : []), ...(Array.isArray(v1) ? v1 : [])]) {
    const id = p?.guid?.text || p?.link;
    if (id) out.push({ id: String(id), title: p.title ?? "", date: new Date(p.pub_date ?? 0) });
  }
  return out;
}

async function loadRss() {
  const xml = await fetchText("https://store.steampowered.com/feeds/news/app/1422450/?cc=ru&l=russian");
  const out = [];
  for (const block of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const pick = (tag) => {
      const m =
        block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, "i")) ??
        block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
      return m ? m[1].trim() : "";
    };
    const id = pick("guid") || pick("link");
    if (id) out.push({ id, title: pick("title"), date: new Date(pick("pubDate") || 0) });
  }
  return out;
}

async function loadLatest() {
  const results = await Promise.allSettled([loadApi(), loadRss()]);
  const merged = [];
  const seen = new Set();
  for (const r of results) {
    if (r.status === "rejected") {
      log("источник не ответил:", String(r.reason?.message ?? r.reason).slice(0, 80));
      continue;
    }
    for (const item of r.value) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      merged.push(item);
    }
  }
  merged.sort((a, b) => b.date - a.date);
  return merged;
}

async function deployStartingSoon() {
  const data = await ghJson(`${GH}/repos/${REPO}/actions/runs?per_page=10`).catch(() => null);
  const runs = data?.workflow_runs ?? [];
  const now = Date.now();
  return runs.some((r) => {
    if (r.name !== "build & deploy (GitHub Pages)") return false;
    if (r.status === "queued" || r.status === "in_progress") return true;
    return now - new Date(r.created_at).getTime() < QUIET_MS;
  });
}

async function dispatchDeploy() {
  const res = await fetch(`${GH}/repos/${REPO}/actions/workflows/deploy.yml/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "deadlockru-yc-watch",
    },
    body: JSON.stringify({ ref: "main" }),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) throw new Error(`dispatch: HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 150)}`);
}

module.exports.handler = async () => {
  if (!TOKEN) return { statusCode: 500, body: "GH_TOKEN is not set" };

  const posted = await loadPosted();
  if (posted.size < 5) {
    log(`в состоянии только ${posted.size} постов — пропускаем`);
    return { statusCode: 200, body: "state looks empty, skip" };
  }

  const latest = await loadLatest();
  if (!latest.length) {
    log("ни один источник не ответил — пропускаем");
    return { statusCode: 200, body: "no sources" };
  }

  const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 3600_000;
  const newOnes = latest.filter((i) => i.date.getTime() >= cutoff && !posted.has(i.id));
  if (!newOnes.length) {
    log(`новых постов нет (последний «${latest[0].title}»)`);
    return { statusCode: 200, body: "no new posts" };
  }

  log(`новые посты: ${newOnes.length}`);
  for (const i of newOnes.slice(0, 5)) log(`  • ${i.title} | ${i.id}`);

  if (await deployStartingSoon()) {
    log("деплой уже идёт или запускался недавно — ждём бота");
    return { statusCode: 200, body: "deploy in progress" };
  }

  await dispatchDeploy();
  log("деплой запущен");
  return { statusCode: 200, body: "deploy dispatched" };
};
