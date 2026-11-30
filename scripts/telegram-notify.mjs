#!/usr/bin/env node
/**
 * Telegram-бот канала: пишет о новых патчах и новостях Deadlock.
 *
 * Источник данных — `public/api/patches.json` (в CI его нет: файл собирается
 * внутри деплоя, поэтому берём живой `https://deadlockru.ru/api/patches.json`).
 *
 * Пост собирается из HTML патчноута: разделы (`[ Общие ]`, `[ Герои ]`),
 * герои и предметы превращаются в отдельные блоки со списками, а не в одну
 * простыню текста. После текста уходит альбом с портретами затронутых героев
 * и иконками предметов (Telegram не умеет картинки внутри текста).
 *
 * Идемпотентность: отправленные id храним в `data/telegram-posted.json`,
 * воркфлоу коммитит его обратно с [skip ci].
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
/** Лимит текста Telegram — 4096; оставляем запас на разметку и ссылку. */
const TEXT_LIMIT = 3950;
/** В альбом Telegram можно положить не больше 10 фото. */
const ALBUM_LIMIT = 10;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- каталог героев и предметов ----------

const CATALOG = { heroes: [], items: [] };

/** Герои, которых ещё нет в каталоге deadlock-api, но они уже есть в патчах.
 *  Иконки лежат в том же бакете, что и остальные портреты. */
const HERO_ALIASES = [
  {
    keys: ["баба", "baba"],
    hero: {
      id: "baba",
      name: "Baba",
      nameRu: "Баба",
      icon: "https://assets-bucket.deadlock-api.com/assets-api-res/images/heroes/baba_card.png",
    },
  },
  // разные варианты перевода одного и того же героя
  { keys: ["вязкость"], to: "Вязкус" },
  { keys: ["плющ"], to: "Плющик" },
  { keys: ["мо и криль"], to: "Мо и Мелкий" },
  { keys: ["медсестра харроу", "медсестра хэрроу"], to: "Сестра Хэрроу" },
  { keys: ["серебро"], to: "Сильвер" },
  { keys: ["doorman"], to: "Швейцар" },
  { keys: ["мертвец дэнни"], to: "Дохлый Дэнни" },
];

function normName(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[«»"'`„“”]/g, "")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim();
}

function buildCatalog(heroes, items) {
  CATALOG.heroes = (heroes ?? []).map((h) => ({
    id: String(h.id),
    name: h.name ?? "",
    nameRu: h.nameRu ?? "",
    icon: h.iconCard || h.iconSmall || "",
  }));
  // добавляем героев, которых нет в каталоге API
  for (const a of HERO_ALIASES) {
    if (a.hero && !CATALOG.heroes.some((h) => h.id === a.hero.id)) {
      CATALOG.heroes.push({ ...a.hero });
    }
  }
  CATALOG.items = (items ?? []).map((i) => ({
    id: String(i.id),
    name: i.name ?? "",
    nameRu: i.nameRu ?? "",
    icon: i.shopImage || i.image || "",
  }));
  CATALOG.heroByKey = new Map();
  for (const h of CATALOG.heroes) {
    for (const n of [h.name, h.nameRu]) {
      const k = normName(n);
      if (k) CATALOG.heroByKey.set(k, h);
    }
  }
  for (const a of HERO_ALIASES) {
    const hero = a.hero
      ? CATALOG.heroes.find((h) => h.id === a.hero.id) ?? a.hero
      : CATALOG.heroes.find((h) => h.nameRu === a.to || h.name === a.to);
    if (!hero) continue;
    for (const n of a.keys) {
      const k = normName(n);
      if (k) CATALOG.heroByKey.set(k, hero);
    }
  }
  CATALOG.itemByKey = new Map();
  for (const i of CATALOG.items) {
    for (const n of [i.name, i.nameRu]) {
      const k = normName(n);
      if (k) CATALOG.itemByKey.set(k, i);
    }
  }
}

export async function loadCatalog() {
  const read = async (rel) => {
    try {
      return JSON.parse(await readFile(path.join(process.cwd(), "public", "data", rel), "utf8"));
    } catch {
      return null;
    }
  };
  const heroes = await read("heroes.json");
  const items = await read("items.json");
  if (heroes?.heroes?.length && items?.items?.length) {
    buildCatalog(heroes.heroes, items.items);
    return;
  }
  // локальных файлов нет — берём с сайта
  for (const [rel, key] of [["heroes.json", "heroes"], ["items.json", "items"]]) {
    try {
      const res = await fetch(`${SITE}/data/${rel}`, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) {
        const data = await res.json();
        if (key === "heroes") CATALOG.heroes = data.heroes ?? [];
        else CATALOG.items = data.items ?? [];
      }
    } catch {
      // без каталога просто не будет иконок
    }
  }
  buildCatalog(CATALOG.heroes, CATALOG.items);
}

// ---------- текст ----------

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

// ---------- разбор патчноута ----------

/** HTML → строки: теги убираем, переносы абзацев сохраняем. */
function toLines(html) {
  return decodeEntities(
    String(html ?? "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/\\\[/g, "[")
    .replace(/\\\]/g, "]")
    .split("\n")
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

function tidyLine(s) {
  return s
    .replace(/\s+-\s+/g, " — ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Патчноут → блоки: раздел, герой, предмет, подзаголовок, обычный пункт.
 * Строки вида «Аполлон: Ответный удар — …» группируются по герою,
 * «Чудовищные патроны: …» — по предмету.
 */
export function parsePatch(html) {
  const lines = toLines(html);
  const parsed = lines.map((line) => {
    if (/^\[.*\]$/.test(line)) {
      return { kind: "section", text: line.replace(/^\[\s*/, "").replace(/\s*\]$/, "").trim() };
    }
    const dash = line.match(/^[-–—•]+\s+(.*)$/);
    if (!dash) return { kind: "paragraph", text: tidyLine(line) };
    const body = dash[1].trim();
    const pm = body.match(/^([^:]{2,60}):\s+(.+)$/);
    if (!pm) return { kind: "bullet", text: tidyLine(body) };
    return { kind: "entry", prefix: pm[1].trim(), rest: tidyLine(pm[2]), body: tidyLine(body) };
  });

  // префиксы, которые повторяются, но не герой и не предмет — подзаголовки («Песочница»)
  const unknownCount = new Map();
  for (const p of parsed) {
    if (p.kind !== "entry") continue;
    const key = normName(p.prefix);
    if (CATALOG.heroByKey.get(key) || CATALOG.itemByKey.get(key)) continue;
    unknownCount.set(key, (unknownCount.get(key) ?? 0) + 1);
  }

  const blocks = [];
  let current = null;
  const open = (block) => {
    blocks.push(block);
    current = block;
  };

  for (const p of parsed) {
    if (p.kind === "section") {
      open({ type: "section", title: p.text });
      current = null;
      continue;
    }
    if (p.kind === "paragraph") {
      open({ type: "paragraph", text: p.text });
      current = null;
      continue;
    }
    if (p.kind === "bullet") {
      if (!current || current.type === "section") open({ type: "list", lines: [] });
      current.lines.push(p.text);
      continue;
    }
    // entry
    const key = normName(p.prefix);
    const hero = CATALOG.heroByKey.get(key);
    const item = CATALOG.itemByKey.get(key);
    if (hero) {
      if (!current || current.type !== "hero" || current.hero.id !== hero.id) {
        open({ type: "hero", hero, lines: [] });
      }
      current.lines.push(p.rest);
    } else if (item) {
      if (!current || current.type !== "item" || current.item.id !== item.id) {
        open({ type: "item", item, lines: [] });
      }
      current.lines.push(p.rest);
    } else if ((unknownCount.get(key) ?? 0) >= 2) {
      // одинаковые подзаголовки подряд («Постоянные усиления») склеиваем в один блок
      if (!current || current.type !== "sub" || current.key !== key) {
        open({ type: "sub", key, title: p.prefix, lines: [] });
      }
      current.lines.push(p.rest);
    } else {
      if (!current || current.type === "section") open({ type: "list", lines: [] });
      current.lines.push(p.body);
    }
  }
  return blocks;
}

const ICONS = { hero: "🦸", item: "🎒", section: "📌" };

/**
 * Блоки → куски текста (HTML). Каждый кусок знает, сколько в нём пунктов,
 * и несёт иконку героя/предмета — в альбом попадут только те, чьи изменения
 * реально вошли в сообщение.
 */
export function renderBlocks(blocks) {
  const chunks = [];
  for (const b of blocks) {
    if (b.type === "section") {
      chunks.push({
        kind: "section",
        html: `${ICONS.section} <b>${escapeHtml(b.title)}</b>`,
        plainLen: b.title.length + 3,
        bullets: 0,
        icon: null,
      });
    } else if (b.type === "paragraph") {
      chunks.push({ kind: "paragraph", html: escapeHtml(b.text), plainLen: b.text.length, bullets: 0, icon: null });
    } else if (b.type === "hero" || b.type === "item") {
      const isHero = b.type === "hero";
      const title = isHero ? b.hero.nameRu || b.hero.name : b.item.nameRu || b.item.name;
      const emoji = isHero ? ICONS.hero : ICONS.item;
      const body = b.lines.map((l) => `• ${escapeHtml(l)}`).join("\n");
      chunks.push({
        kind: b.type,
        html: `${emoji} <b>${escapeHtml(title)}</b>\n${body}`,
        plainLen: title.length + b.lines.reduce((n, l) => n + l.length + 3, 0),
        bullets: b.lines.length,
        icon: { url: isHero ? b.hero.icon : b.item.icon, label: title },
      });
    } else if (b.type === "sub") {
      const body = b.lines.map((l) => `• ${escapeHtml(l)}`).join("\n");
      chunks.push({
        kind: "sub",
        html: `<b>${escapeHtml(b.title)}</b>\n${body}`,
        plainLen: b.title.length + b.lines.reduce((n, l) => n + l.length + 3, 0),
        bullets: b.lines.length,
        icon: null,
      });
    } else {
      const body = b.lines.map((l) => `• ${escapeHtml(l)}`).join("\n");
      chunks.push({
        kind: "list",
        html: body,
        plainLen: b.lines.reduce((n, l) => n + l.length + 3, 0),
        bullets: b.lines.length,
        icon: null,
      });
    }
  }
  return chunks;
}

export function buildPost(item) {
  const title = item.titleRu?.trim() || item.title?.trim() || "Обновление Deadlock";
  const date = fmtDate(item.pubDate);
  const url = `${SITE}/patches/${patchSlug(item)}/`;
  const kind = item.isPatch ? "🛠 <b>Патч Deadlock</b>" : "📰 <b>Новость Deadlock</b>";
  const header = `${kind}\n<b>${escapeHtml(title)}</b>${date ? `\n<i>${escapeHtml(date)}</i>` : ""}`;
  const footer = `\n\n<a href="${url}">Читать полностью на deadlockru.ru</a>`;

  const chunks = renderBlocks(parsePatch(item.contentRu || item.content));

  // Группируем по разделам, чтобы в длинном патче досталось место каждому:
  // «Общие», «Предметы», «Герои» — а не только первому.
  const groups = [];
  let group = null;
  for (const c of chunks) {
    if (!group || c.kind === "section") {
      group = { chunks: [] };
      groups.push(group);
    }
    group.chunks.push(c);
  }

  // Считаем в «сырых» символах HTML: Telegram лимит 4096, держимся с запасом.
  const budget = Math.max(600, TEXT_LIMIT - header.length - footer.length);
  let remaining = budget;
  let body = "";
  const keptIcons = [];
  const seenIcons = new Set();
  const moreLine = (n) => `\n<i>…ещё ${n} ${plural(n, "изменение", "изменения", "изменений")} в этом разделе.</i>`;

  for (let gi = 0; gi < groups.length; gi++) {
    const g = groups[gi];
    // делим остаток между текущим и следующими разделами
    const share = Math.floor(remaining / (groups.length - gi));
    let used = 0;
    let keptBullets = 0;
    let totalBullets = 0;
    let skipped = 0;
    const kept = [];
    for (const c of g.chunks) {
      totalBullets += c.bullets;
      const raw = c.html.length + 2;
      if (used + raw + 90 > share && kept.length) {
        skipped += c.bullets;
        continue;
      }
      kept.push(c);
      used += raw;
      keptBullets += c.bullets;
    }
    for (const c of kept) {
      body += `\n\n${c.html}`;
      if (c.icon?.url && !seenIcons.has(c.icon.url)) {
        seenIcons.add(c.icon.url);
        keptIcons.push({ ...c.icon, count: c.bullets });
      }
    }
    const left = skipped || totalBullets - keptBullets;
    if (left > 0) {
      const line = moreLine(left);
      body += line;
      used += line.length;
    }
    remaining -= used;
  }

  return {
    text: `${header}${body || `\n\n${escapeHtml(cut(plain(item.contentRu || item.content), 600))}`}${footer}`,
    icons: keptIcons.slice(0, ALBUM_LIMIT).map((i) => ({
      ...i,
      caption: `${i.label} · ${i.count} ${plural(i.count, "изменение", "изменения", "изменений")}`,
    })),
    iconsTotal: keptIcons.length,
  };
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// ---------- Telegram ----------

async function tg(method, payload) {
  if (DRY_RUN) {
    console.log(`[dry-run] ${method}`, JSON.stringify(payload).slice(0, 400));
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
  const { text, icons, iconsTotal } = buildPost(item);
  await tg("sendMessage", {
    chat_id: CHAT_ID,
    text,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: false },
  });

  if (icons.length >= 2) {
    await sleep(700);
    const media = icons.map((i) => ({
      type: "photo",
      media: i.url,
      caption: i.caption,
    }));
    try {
      await tg("sendMediaGroup", { chat_id: CHAT_ID, media });
    } catch (e) {
      console.warn(`альбом иконок не отправился: ${e.message}`);
    }
  } else if (icons.length === 1) {
    // одна иконка — обычное фото с подписью
    await sleep(700);
    try {
      await tg("sendPhoto", { chat_id: CHAT_ID, photo: icons[0].url, caption: icons[0].caption });
    } catch (e) {
      console.warn(`фото не отправилось: ${e.message}`);
    }
  }
  if (iconsTotal > icons.length) {
    console.log(`иконок больше лимита альбома: ${icons.length} из ${iconsTotal}`);
  }
}

// ---------- состояние ----------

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

// ---------- данные ----------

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

// ---------- main ----------

async function main() {
  await loadCatalog();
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
