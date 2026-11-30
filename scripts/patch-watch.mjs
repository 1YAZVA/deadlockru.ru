#!/usr/bin/env node
/**
 * Быстрый сторож патчей.
 *
 * Раз в 5 минут смотрит, не появился ли новый пост в deadlock-api. Если появился —
 * сразу запускает деплой сайта (workflow_dispatch). Деплой синкает данные,
 * публикует страницу патча, а после него telegram-бот отправляет пост в канал.
 *
 * Зачем: обычный cron деплоя — раз в 2 часа, поэтому патч мог ждать канал
 * до двух часов. Сторож сокращает это до ~5–8 минут.
 *
 * Сам ничего не публикует и не переводит: перевод и кеш делает синк сайта,
 * бот берёт уже готовый русский текст.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";

const API = "https://api.deadlock-api.com";
const GH = "https://api.github.com";
const REPO = process.env.GITHUB_REPOSITORY || "1YAZVA/deadlockru.ru";
const TOKEN = (process.env.GH_TOKEN || "").trim();
const DRY_RUN = process.env.DRY_RUN === "1";
const STATE_FILE = path.join(process.cwd(), "data", "telegram-posted.json");
/** Посты старше этого срока не считаем «новыми» (защита от пустого состояния). */
const MAX_AGE_DAYS = 7;
/** Не запускаем деплой, если он и так идёт. */
const DEPLOY_WORKFLOW = "build & deploy (GitHub Pages)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url, { timeout = 30_000, tries = 3, headers = {} } = {}) {
  let lastErr;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "deadlockru-patch-watch", ...headers },
        signal: AbortSignal.timeout(timeout),
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastErr = e;
      if (i < tries - 1) await sleep(3000 * (i + 1));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function loadPosted() {
  try {
    const raw = await readFile(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return new Set((parsed.posted ?? []).map(String));
  } catch {
    return null;
  }
}

/** Свежие посты из deadlock-api в том же виде id, что и в patches.json. */
async function loadLatest() {
  const [v2, v1] = await Promise.all([
    fetchJson(`${API}/v2/patches`).catch(() => []),
    fetchJson(`${API}/v1/patches`).catch(() => []),
  ]);
  const rows = [...(Array.isArray(v2) ? v2 : []), ...(Array.isArray(v1) ? v1 : [])];
  const seen = new Set();
  const items = [];
  for (const p of rows) {
    const id = p?.guid?.text || p?.link;
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const date = new Date(p.pub_date ?? p.pubDate ?? 0);
    items.push({ id: String(id), title: p.title ?? "", date, isPatch: true });
  }
  items.sort((a, b) => b.date - a.date);
  return items;
}

async function fetchText(url, timeout = 25_000) {
  const res = await fetch(url, {
    headers: { "User-Agent": "deadlockru-patch-watch" },
    signal: AbortSignal.timeout(timeout),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

/** Запасной источник, если deadlock-api молчит: русский RSS новостей Steam. */
async function loadSteamRss() {
  const xml = await fetchText("https://store.steampowered.com/feeds/news/app/1422450/?cc=ru&l=russian");
  const items = [];
  for (const block of xml.match(/<item>[\s\S]*?<\/item>/g) ?? []) {
    const pick = (tag) => {
      const m =
        block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`, "i")) ??
        block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
      return m ? m[1].trim() : "";
    };
    const id = pick("guid") || pick("link");
    if (!id) continue;
    const date = new Date(pick("pubDate") || 0);
    items.push({ id, title: pick("title"), date, isPatch: true });
  }
  items.sort((a, b) => b.date - a.date);
  return items;
}

async function deployBusy() {
  const data = await fetchJson(`${GH}/repos/${REPO}/actions/runs?per_page=10`, {
    headers: { Authorization: `Bearer ${TOKEN}`, Accept: "application/vnd.github+json" },
  }).catch(() => null);
  const runs = data?.workflow_runs ?? [];
  return runs.some(
    (r) => r.name === DEPLOY_WORKFLOW && (r.status === "queued" || r.status === "in_progress"),
  );
}

async function dispatchDeploy() {
  const res = await fetch(`${GH}/repos/${REPO}/actions/workflows/deploy.yml/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "deadlockru-patch-watch",
    },
    body: JSON.stringify({ ref: "main" }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`dispatch: HTTP ${res.status} ${body.slice(0, 200)}`);
  }
}

async function main() {
  if (!TOKEN) {
    console.log("GH_TOKEN не задан — нечего делать");
    return;
  }
  const posted = await loadPosted();
  if (!posted || posted.size < 5) {
    console.log("состояние отправленного ещё не заполнено — пропускаем (защита от ложного старта)");
    return;
  }

  let latest = await loadLatest();
  if (!latest.length) {
    console.log("deadlock-api молчит — пробуем RSS Steam");
    latest = await loadSteamRss().catch(() => []);
  }
  if (!latest.length) {
    console.log("не удалось получить список постов — пропускаем");
    return;
  }

  const cutoff = Date.now() - MAX_AGE_DAYS * 24 * 3600_000;
  const fresh = latest.filter((i) => i.date.getTime() >= cutoff);
  const newOnes = fresh.filter((i) => !posted.has(i.id));
  if (!newOnes.length) {
    console.log(`новых постов нет (проверено ${fresh.length}, последний «${latest[0].title}»)`);
    return;
  }

  console.log(`найдено новых постов: ${newOnes.length}`);
  for (const i of newOnes.slice(0, 5)) {
    console.log(`  • ${i.date.toISOString().slice(0, 16)} | ${i.title} | ${i.id}`);
  }

  if (await deployBusy()) {
    console.log("деплой уже идёт — ждём его завершения, повторно не запускаем");
    return;
  }

  if (DRY_RUN) {
    console.log("[dry-run] запустили бы деплой (workflow_dispatch)");
    return;
  }

  await dispatchDeploy();
  console.log("деплой запущен: после него бот отправит пост в Telegram");
}

main().catch((e) => {
  console.error("patch-watch failed:", e instanceof Error ? e.message : e);
  process.exit(1);
});
