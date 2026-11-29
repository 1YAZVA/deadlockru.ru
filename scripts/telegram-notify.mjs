#!/usr/bin/env node
/**
 * Telegram-бот канала: пишет о новых патчах и новостях Deadlock.
 *
 * Источник данных — `public/api/patches.json`, который собирает deploy-воркфлоу
 * (там уже есть русские заголовки и текст, включая автоперевод).
 *
 * Идемпотентность: отправленные id храним в `data/telegram-posted.json`,
 * воркфлоу коммитит его обратно с [skip ci]. Поэтому один и тот же патч
 * не уходит в канал дважды, даже если деплой запускался несколько раз.
 *
 * Режимы (переменная MODE):
 *   normal — отправить всё новое с прошлого прогона (по умолчанию);
 *   latest — отправить только самый свежий пост (проверка бота в канале).
 *
 * DRY_RUN=1 — ничего не отправлять, только напечатать сообщения.
 */
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://deadlockru.ru";
const API_FILE = path.join(process.cwd(), "public", "api", "patches.json");
const STATE_FILE = path.join(process.cwd(), "data", "telegram-posted.json");
const TOKEN = (process.env.TG_BOT_TOKEN ?? "").trim();
const CHAT_ID = (process.env.TG_CHAT_ID ?? "").trim();
const MODE = (process.env.MODE ?? "normal").toLowerCase();
const DRY_RUN = process.env.DRY_RUN === "1";
/** Сколько сообщений максимум за один прогон — чтобы не залить канал пачкой. */
const MAX_PER_RUN = 5;
/** Сколько id хранить в состоянии. */
const KEEP_IDS = 300;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeEntities(s) {
  return String(s)
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&");
}

function plain(html) {
  return decodeEntities(
    String(html ?? "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<\/(p|div|li|h[1-6])>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();
}

function cut(text, max) {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const at = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  const base = at > max * 0.5 ? slice.slice(0, at + 1) : slice;
  return base.trimEnd() + "…";
}

/** Как в src/lib/slugs.ts: /patches/<последний сегмент ссылки>/ */
function patchSlug(item) {
  const seg = String(item.id).split("?")[0].replace(/\/+$/, "").split("/").pop() || "";
  const clean = seg
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (clean) return clean;
  return String(item.pubDate).slice(0, 10) || "patch";
}

function fmtDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric" }).format(d);
}

export function buildMessage(item) {
  const title = item.titleRu?.trim() || item.title?.trim() || "Обновление Deadlock";
  const date = fmtDate(item.pubDate);
  const kind = item.isPatch ? "🛠 <b>Патч Deadlock</b>" : "📰 <b>Новость Deadlock</b>";
  const url = `${SITE}/patches/${patchSlug(item)}/`;
  const body = plain(item.contentRu || item.content);

  const head = `${kind}\n\n<b>${escapeHtml(title)}</b>${date ? `\n<i>${escapeHtml(date)}</i>` : ""}\n\n`;
  const tail = `\n\n<a href="${url}">Читать на сайте</a>`;
  const photo = /^https?:\/\//i.test(item.imageUrl ?? "") ? item.imageUrl : "";

  if (photo) {
    // подпись к фото ограничена 1024 символами (с учётом HTML-разметки)
    let max = Math.max(120, Math.min(700, 1024 - head.length - tail.length - 8));
    let html = `${head}${escapeHtml(cut(body, max))}${tail}`;
    while (html.length > 1024 && max > 80) {
      max = Math.floor(max * 0.85);
      html = `${head}${escapeHtml(cut(body, max))}${tail}`;
    }
    return { html: html.length > 1024 ? `${head}${tail}` : html, photo };
  }
  const excerpt = cut(body, 900);
  return { html: `${head}${escapeHtml(excerpt)}${tail}`, photo: "" };
}

async function tg(method, payload) {
  if (DRY_RUN) {
    console.log(`[dry-run] ${method}`, JSON.stringify(payload).slice(0, 300));
    return { ok: true };
  }
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    const desc = data?.description ?? `HTTP ${res.status}`;
    throw new Error(`Telegram ${method}: ${desc}`);
  }
  return data.result;
}

async function send(item) {
  const { html, photo } = buildMessage(item);
  const base = {
    chat_id: CHAT_ID,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: false },
  };
  if (photo) {
    try {
      return await tg("sendPhoto", { ...base, photo, caption: html });
    } catch (e) {
      console.warn(`фото не отправилось (${e.message}), шлём текстом`);
    }
  }
  return tg("sendMessage", { ...base, text: html });
}

async function loadState() {
  try {
    const raw = await readFile(STATE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return { posted: Array.isArray(parsed.posted) ? parsed.posted.map(String) : [] };
  } catch {
    return null;
  }
}

async function saveState(posted) {
  await mkdir(path.dirname(STATE_FILE), { recursive: true });
  await writeFile(
    STATE_FILE,
    JSON.stringify(
      {
        comment: "id постов из /api/patches.json, уже отправленных в Telegram-канал",
        updatedAt: new Date().toISOString(),
        posted: posted.slice(-KEEP_IDS),
      },
      null,
      2,
    ) + "\n",
  );
}

async function loadItems() {
  // В CI файла public/api/patches.json нет: он собирается только внутри деплоя.
  // Поэтому берём живой экспорт; локально (если файл есть) читаем его.
  try {
    const data = JSON.parse(await readFile(API_FILE, "utf8"));
    console.log("источник: локальный public/api/patches.json");
    return data.items ?? [];
  } catch {
    // файла нет — идём в сеть
  }

  const url = `${SITE}/api/patches.json?cb=${Date.now()}`;
  let lastErr;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "deadlockru-telegram-bot" },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      console.log(`источник: ${SITE}/api/patches.json`);
      return data.items ?? [];
    } catch (e) {
      lastErr = e;
      if (attempt < 3) await sleep(5000 * (attempt + 1));
    }
  }
  throw new Error(`не удалось загрузить patches.json: ${lastErr?.message ?? lastErr}`);
}

async function main() {
  const items = (await loadItems()).filter((i) => i && i.id);
  if (!items.length) {
    console.log("в patches.json нет записей — нечего отправлять");
    return;
  }

  if (!DRY_RUN && (!TOKEN || !CHAT_ID)) {
    console.log("TG_BOT_TOKEN / TG_CHAT_ID не заданы — пропускаем (секреты не настроены)");
    return;
  }

  let state = await loadState();
  if (!state) {
    if (MODE !== "latest") {
      // Первый запуск: не спамим канал всей историей, просто запоминаем текущее.
      await saveState(items.map((i) => String(i.id)));
      console.log(`первый запуск: запомнили ${items.length} постов, в канал ничего не отправляем`);
      return;
    }
    // Проверка бота: отправляем только самый свежий пост, остальное запоминаем.
    state = { posted: items.slice(1).map((i) => String(i.id)) };
  }

  const posted = new Set(state.posted);
  let queue;
  if (MODE === "latest") {
    queue = [items[0]];
    console.log(`режим latest: проверяем бота на посте «${items[0].titleRu || items[0].title}»`);
  } else {
    queue = items.filter((i) => !posted.has(String(i.id))).slice(0, MAX_PER_RUN).reverse();
  }

  if (!queue.length) {
    console.log("новых постов нет");
    return;
  }

  const sent = [];
  for (const item of queue) {
    const label = item.titleRu || item.title;
    try {
      await send(item);
      sent.push(String(item.id));
      console.log(`отправлено: ${label}`);
    } catch (e) {
      console.error(`не отправлено «${label}»: ${e.message}`);
      if (/chat not found|not enough rights|bot was blocked|forbidden/i.test(e.message)) {
        // проблема с доступом бота — нет смысла долбить остальные посты
        break;
      }
    }
    await sleep(1200);
  }

  if (sent.length) {
    for (const id of sent) posted.add(id);
    await saveState([...posted]);
    console.log(`итого отправлено: ${sent.length}`);
  } else {
    process.exitCode = 1;
  }
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  main().catch((e) => {
    console.error("telegram-notify failed:", e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
