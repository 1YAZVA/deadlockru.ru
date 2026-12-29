"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Download, ExternalLink, Eye, Github, Heart, Search } from "lucide-react";
import type { HeroRow, ModRow, ModsResponse } from "@/lib/site";
import { apiGet, fmtDate, fmtInt, viaImgProxy } from "@/lib/site";
import { DLMM_REPO, DLMM_SETUP, DLMM_PORTABLE, DLMM_PAGE } from "@/lib/mod-manager";
import { readConsent } from "@/lib/analytics-consent";
import { EmptyState, FreshChip, SectionHeader, Spinner, countLabel } from "./shared";

/**
 * Каталог модов Deadlock с GameBanana.
 *
 * Данные приезжают статическим снапшотом (/api/mods.json), который собирается
 * при деплое (весь каталог GameBanana, ~6 тыс. модов). Превью грузятся лениво
 * с CDN GameBanana, файлы модов мы не храним — карточка ведёт на GameBanana.
 * Герои приходят из page.tsx, поэтому подфильтр скинов показывает русские
 * имена и иконки без дополнительного запроса.
 */

const CATEGORY_RU: Record<string, string> = {
  Skins: "Скины",
  HUD: "Интерфейс",
  Maps: "Карты",
  Sounds: "Звуки",
  "Model Replacement": "Модели",
  "Gameplay Modifications": "Геймплей",
  "Quality of Life/Fixes": "Улучшения",
  Animations: "Анимации",
  "Other/Misc": "Разное",
};

const CATEGORY_COLOR: Record<string, string> = {
  Skins: "var(--accent)",
  HUD: "var(--spirit)",
  Maps: "var(--vitality)",
  Sounds: "var(--weapon)",
  "Model Replacement": "var(--danger)",
  "Gameplay Modifications": "var(--ok)",
  "Quality of Life/Fixes": "var(--ok)",
  Animations: "var(--weapon)",
  "Other/Misc": "var(--muted2)",
};

type SortKey = "popular" | "new" | "updated";

const PAGE_STEP = 24;

/** Разные написания подкатегорий GameBanana → имя героя в нашей базе. */
const HERO_ALIAS: Record<string, string> = {
  doorman: "the doorman",
  "ratking flag": "rat king",
  ratking: "rat king",
};

/** Русские подписи для не-геройских подкатегорий GameBanana. */
const SUB_RU: Record<string, string> = {
  "Character HUD": "Интерфейс героя",
  "Items HUD": "Интерфейс предметов",
  Gameplay: "Геймплей",
  Cursors: "Курсоры",
  "Soul Container": "Контейнеры душ",
  Hideout: "Убежище",
  Breakables: "Разрушаемые объекты",
  "Spirit Urn": "Урна духов",
  "Active Items": "Активные предметы",
  "Sinner's Sacrifice": "Жертва грешника",
  Troopers: "Крипы",
  NPCs: "NPC",
  Midboss: "Мидбосс",
  Haunts: "Призраки",
  Patrons: "Патроны",
  Guardian: "Страж",
  Walker: "Шагатель",
  Accessibility: "Доступность",
  "Faithful/Vanilla+": "Ваниль / Faithful+",
};

function catLabel(en: string) {
  return CATEGORY_RU[en] ?? en;
}


const DLMM_FEATURES = ["Каталог GameBanana", "Установка .vpk в один клик", "Запуск с модами и в ваниле", "Без Python"];

/** Клик по скачиванию — цель Метрики. Если счётчика нет, ссылка всё равно работает. */
function trackDlmm(where: string) {
  if (readConsent() !== "accepted") return;
  try {
    const w = window as unknown as {
      ym?: (id: number, action: string, goal: string, params?: Record<string, unknown>) => void;
    };
    w.ym?.(114300683, "reachGoal", "dlmm_download", { where });
  } catch {
    /* ignore */
  }
}

/**
 * Витрина нашего Deadlock Mod Manager: приложение ставит моды с GameBanana
 * в один клик. Ссылки ведут на latest-релиз, поэтому руками обновлять
 * версию на сайте не нужно — достаточно выпустить новый релиз на GitHub.
 */
function DlmmPromo() {
  return (
    <div
      className="card-dl relative mb-6 overflow-hidden p-5 sm:p-6"
      style={{ borderColor: "color-mix(in srgb, var(--accent) 34%, var(--line))" }}
    >
      <div
        className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full opacity-[0.14] blur-3xl"
        style={{ background: "var(--accent)" }}
        aria-hidden
      />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
        <img
          src="/dlmm/logo.png"
          alt="Логотип Deadlock Mod Manager"
          width={88}
          height={88}
          className="h-[72px] w-[72px] shrink-0 rounded-2xl border border-[var(--line)] bg-[#0d1110] object-contain p-1.5 sm:h-[88px] sm:w-[88px]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--accent)]">
              Наше приложение
            </span>
            <span className="rounded-full border border-[var(--ok)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--ok)]">
              Бесплатно · открытый код
            </span>
          </div>
          <h3 className="mt-1 font-display text-xl font-bold sm:text-2xl">Deadlock Mod Manager</h3>
          <p className="mt-1 max-w-2xl text-sm text-[var(--muted2)]">
            Ставит моды с GameBanana в один клик: сам скачивает и распаковывает <b>.vpk</b> в папку игры,
            включает и отключает моды, запускает Deadlock с модами или в ваниле. Python и другие программы
            не нужны — всё внутри установщика.
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {DLMM_FEATURES.map((f) => (
              <span
                key={f}
                className="rounded-full border border-[var(--line)] bg-[var(--panel2)] px-2.5 py-1 text-[11px] text-[var(--muted2)]"
              >
                {f}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <a
              href={DLMM_SETUP}
              onClick={() => trackDlmm("setup")}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[#0D1110] transition hover:brightness-110"
            >
              <Download className="h-4 w-4" aria-hidden />
              Скачать для Windows
            </a>
            <a
              href={DLMM_PORTABLE}
              onClick={() => trackDlmm("portable")}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] px-3.5 py-2 text-sm text-[var(--muted2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Portable ZIP
            </a>
            <a
              href={DLMM_REPO}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackDlmm("github")}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] px-3.5 py-2 text-sm text-[var(--muted2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              <Github className="h-4 w-4" aria-hidden />
              GitHub
            </a>
          </div>
          <a href={DLMM_PAGE} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--accent)] hover:underline">
            Подробнее о менеджере: инструкция и скриншоты <span aria-hidden>→</span>
          </a>
          <p className="mt-2 text-[11px] text-[var(--muted2)]">
            Windows 10/11 · установщик без прав администратора · последняя версия с GitHub · лицензия MIT
          </p>
        </div>
      </div>
    </div>
  );
}

function ModThumb({ mod }: { mod: ModRow }) {
  const [failed, setFailed] = useState(false);
  if (!mod.thumb || failed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#1A211E] font-display text-2xl font-bold text-[var(--muted2)]">
        {mod.name.slice(0, 2).toUpperCase()}
      </div>
    );
  }
  return (
    <img
      src={viaImgProxy(mod.thumb)}
      alt={mod.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
    />
  );
}

export function ModsSection({ heroes }: { heroes: HeroRow[] }) {
  const [data, setData] = useState<ModsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [sub, setSub] = useState<string | null>(null);
  const [subsExpanded, setSubsExpanded] = useState(false);
  const [sort, setSort] = useState<SortKey>("popular");
  const [visible, setVisible] = useState(PAGE_STEP);

  useEffect(() => {
    apiGet<ModsResponse>("/api/mods")
      .then(setData)
      .catch(() => setFailed(true))
      .finally(() => setLoading(false));
  }, []);

  // смена фильтра/поиска/сортировки — снова показываем первую страницу
  useEffect(() => {
    setVisible(PAGE_STEP);
  }, [q, category, sub, sort]);

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of data?.mods ?? []) map.set(m.category, (map.get(m.category) ?? 0) + 1);
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [data]);

  const heroByName = useMemo(() => {
    const map = new Map<string, HeroRow>();
    for (const h of heroes) map.set(h.name.toLowerCase(), h);
    return map;
  }, [heroes]);

  // Приводим подкатегорию к одному ключу: герои — к имени из нашей базы,
  // опечатку GameBanana «Faithul/Vanilla+» — к правильному варианту.
  const canonSub = useMemo(() => {
    const cache = new Map<string, string>();
    return (raw?: string | null) => {
      const src = (raw ?? "").trim();
      const hit = cache.get(src);
      if (hit !== undefined) return hit;
      const key = src.toLowerCase();
      const hero = heroByName.get(HERO_ALIAS[key] ?? key);
      const canon = hero
        ? `hero:${hero.name}`
        : key === "faithul/vanilla+"
          ? "Faithful/Vanilla+"
          : src;
      cache.set(src, canon);
      return canon;
    };
  }, [heroByName]);

  // Человеческая подпись подкатегории: русское имя героя или наш перевод
  const subLabel = useMemo(() => {
    const cache = new Map<string, string>();
    return (raw?: string | null) => {
      const src = (raw ?? "").trim();
      const hit = cache.get(src);
      if (hit !== undefined) return hit;
      const key = canonSub(src);
      let label = "";
      if (key.startsWith("hero:")) {
        const name = key.slice(5);
        label = heroByName.get(name.toLowerCase())?.nameRu || name;
      } else if (key) {
        label = SUB_RU[key] ?? key;
      }
      cache.set(src, label);
      return label;
    };
  }, [canonSub, heroByName]);

  // Подфильтры категории: герои для скинов/моделей, разделы для интерфейса
  const subItems = useMemo(() => {
    if (category === "all") return [];
    const map = new Map<string, number>();
    for (const m of data?.mods ?? []) {
      if (m.category !== category) continue;
      const key = canonSub(m.subcategory);
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return [...map.entries()]
      .map(([key, count]) => {
        if (key.startsWith("hero:")) {
          const name = key.slice(5);
          const hero = heroByName.get(name.toLowerCase());
          return { key, count, label: hero?.nameRu || name, icon: hero?.iconSmall || "" };
        }
        const empty = key ? SUB_RU[key] ?? key : category === "Skins" ? "Герой не указан" : "Не указано";
        return { key, count, label: empty, icon: "" };
      })
      .sort((a, b) => {
        // сначала герои, потом служебные подкатегории и «не указано»
        const ah = a.key.startsWith("hero:");
        const bh = b.key.startsWith("hero:");
        if (ah !== bh) return ah ? -1 : 1;
        if (!a.key && b.key) return 1;
        if (a.key && !b.key) return -1;
        return b.count - a.count;
      });
  }, [data, category, canonSub, heroByName]);

  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    let arr = data?.mods ?? [];
    if (category !== "all") arr = arr.filter((m) => m.category === category);
    if (sub) arr = arr.filter((m) => canonSub(m.subcategory) === sub);
    if (ql) {
      arr = arr.filter((m) =>
        [m.name, m.author, m.subcategory, subLabel(m.subcategory), catLabel(m.category)]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(ql)
      );
    }
    arr = [...arr];
    if (sort === "popular") arr.sort((a, b) => b.likes - a.likes || b.views - a.views);
    if (sort === "new") arr.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    if (sort === "updated") arr.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
    return arr;
  }, [data, q, category, sub, sort, canonSub, subLabel]);

  const shown = list.slice(0, visible);

  return (
    <section className="container-dl py-10">
      <SectionHeader
        kicker="Сообщество GameBanana"
        title="Моды Deadlock"
        lead="Скины, интерфейс, звуки и геймплейные модификации с GameBanana — крупнейшей базы модов. Здесь весь каталог модов Deadlock с фильтрами по категориям и героям. Ставить моды удобнее через наш Deadlock Mod Manager — он скачивает и распаковывает их в один клик."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://gamebanana.com/games/20948"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1 text-xs text-[var(--muted2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              Все моды на GameBanana <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
            {data ? <FreshChip at={data.updatedAt} prefix="Подборка обновлена" /> : null}
          </div>
        }
      />

      <DlmmPromo />

      {loading ? (
        <Spinner label="Загружаем каталог модов…" />
      ) : failed || !data ? (
        <EmptyState
          title="Каталог модов недоступен"
          hint="Не удалось загрузить подборку GameBanana. Обновите страницу позже — данные пересобираются при деплое."
        />
      ) : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="relative w-full max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted2)]" aria-hidden />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Поиск мода, героя или автора…"
                className="w-full rounded-full border border-[var(--line)] bg-[var(--panel)] py-2 pl-9 pr-4 text-sm outline-none placeholder:text-[var(--muted2)] focus:border-[var(--accent)]"
                aria-label="Поиск модов"
              />
            </div>
            <div className="inline-flex rounded-full border border-[var(--line)] bg-[var(--panel)] p-1">
              {([
                { k: "popular", label: "Популярные" },
                { k: "new", label: "Новые" },
                { k: "updated", label: "Обновлённые" },
              ] as const).map(({ k, label }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSort(k)}
                  className={`rounded-full px-3.5 py-1.5 text-sm transition-colors ${sort === k ? "bg-[var(--accent)] font-semibold text-[#0D1110]" : "text-[var(--muted2)] hover:text-[var(--ink)]"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="ml-auto text-xs text-[var(--muted2)]">
              {countLabel(list.length, "мод", "мода", "модов")} в подборке · всего {fmtInt(data.total)} на GameBanana
            </span>
          </div>

          <div className="mb-6 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCategory("all");
                setSub(null);
                setSubsExpanded(false);
              }}
              className={`rounded-full border px-3 py-1.5 text-xs transition-colors ${category === "all" ? "border-[var(--accent)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted2)] hover:text-[var(--ink)]"}`}
            >
              Все · {fmtInt(data.mods.length)}
            </button>
            {categories.map(([en, count]) => {
              const color = CATEGORY_COLOR[en] ?? "var(--accent)";
              const active = category === en;
              return (
                <button
                  key={en}
                  type="button"
                  onClick={() => {
                    setCategory(en);
                    setSub(null);
                    setSubsExpanded(false);
                  }}
                  className="rounded-full border px-3 py-1.5 text-xs transition-colors"
                  style={{
                    borderColor: active ? color : "var(--line)",
                    color: active ? color : "var(--muted2)",
                    background: active ? "color-mix(in srgb, currentColor 10%, transparent)" : "transparent",
                  }}
                >
                  {catLabel(en)} · {fmtInt(count)}
                </button>
              );
            })}
          </div>

          {category !== "all" && subItems.length > 1 ? (
            <div className="mb-6 rounded-xl border border-[var(--line)] bg-[var(--panel2)] p-3">
              <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted2)]">
                  {category === "Skins" ? "Герой" : "Подкатегория"}
                </span>
                <span className="text-[11px] text-[var(--muted2)]">
                  {sub
                    ? `выбрано: ${subItems.find((s) => s.key === sub)?.label ?? "—"}`
                    : "выберите, чтобы сузить подборку"}
                </span>
                {sub ? (
                  <button
                    type="button"
                    onClick={() => setSub(null)}
                    className="text-[11px] text-[var(--accent)] hover:underline"
                  >
                    сбросить
                  </button>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(subsExpanded ? subItems : subItems.slice(0, 18)).map(({ key, count, label, icon }) => {
                  const active = sub === key;
                  return (
                    <button
                      key={key || "none"}
                      type="button"
                      onClick={() => setSub(active ? null : key)}
                      title={label}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? "border-[var(--accent)] font-semibold text-[var(--accent)]"
                          : "border-[var(--line)] text-[var(--muted2)] hover:border-[var(--accent)] hover:text-[var(--ink)]"
                      }`}
                      style={active ? { background: "color-mix(in srgb, currentColor 12%, transparent)" } : undefined}
                    >
                      {icon ? (
                        <img src={icon} alt="" loading="lazy" className="h-4 w-4 rounded-full object-cover" />
                      ) : null}
                      {label} · {fmtInt(count)}
                    </button>
                  );
                })}
                {subItems.length > 18 ? (
                  <button
                    type="button"
                    onClick={() => setSubsExpanded((v) => !v)}
                    className="rounded-full border border-dashed border-[var(--line)] px-2.5 py-1 text-xs text-[var(--muted2)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
                  >
                    {subsExpanded ? "Свернуть" : `Ещё ${fmtInt(subItems.length - 18)}`}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {shown.length === 0 ? (
            <EmptyState title="Ничего не найдено" hint="Попробуйте другое название, героя или категорию." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {shown.map((m) => {
                const color = CATEGORY_COLOR[m.category] ?? "var(--accent)";
                return (
                  <a
                    key={m.id}
                    href={m.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="card-dl group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5"
                  >
                    <div className="relative aspect-video overflow-hidden bg-[#1A211E]">
                      <ModThumb mod={m} />
                      <span
                        className="absolute left-2 top-2 rounded-full bg-[rgba(13,17,16,0.86)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider backdrop-blur-sm"
                        style={{ color, border: `1px solid ${color}` }}
                      >
                        {catLabel(m.category)}
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-3.5">
                      <h3 className="line-clamp-2 font-display text-sm font-bold leading-snug group-hover:text-[var(--accent)]">
                        {m.name}
                      </h3>
                      <div className="mt-1 truncate text-[11px] text-[var(--muted2)]">
                        {subLabel(m.subcategory) ? `${subLabel(m.subcategory)} · ` : ""}
                        {m.author || "неизвестный автор"}
                      </div>
                      <div className="mt-auto flex items-center gap-3 pt-3 text-[11px] text-[var(--muted2)]">
                        <span className="inline-flex items-center gap-1" title="Лайки">
                          <Heart className="h-3 w-3" aria-hidden /> {fmtInt(m.likes)}
                        </span>
                        <span className="inline-flex items-center gap-1" title="Просмотры">
                          <Eye className="h-3 w-3" aria-hidden /> {fmtInt(m.views)}
                        </span>
                        <span className="ml-auto inline-flex items-center gap-1" title="Дата публикации">
                          <CalendarDays className="h-3 w-3" aria-hidden /> {fmtDate(m.createdAt)}
                        </span>
                      </div>
                    </div>
                  </a>
                );
              })}
            </div>
          )}

          {visible < list.length ? (
            <div className="mt-6 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setVisible((v) => v + PAGE_STEP)}
                className="rounded-full border border-[var(--line)] bg-[var(--panel)] px-5 py-2 text-sm text-[var(--ink)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                Показать ещё {Math.min(PAGE_STEP, list.length - visible)}
              </button>
              <span className="text-xs text-[var(--muted2)]">
                Показано {fmtInt(shown.length)} из {fmtInt(list.length)}
              </span>
            </div>
          ) : null}

          <div className="mt-8 rounded-xl border border-[var(--line)] bg-[var(--panel2)] p-4 text-xs leading-relaxed text-[var(--muted2)]">
            <p>
              <b className="text-[var(--ink)]">Файлы модов размещены на GameBanana.</b> Deadlock//RU показывает
              каталог, названия, авторов и превью, но не хранит и не распространяет сами моды. Устанавливайте
              модификации на свой риск: сторонние файлы не проверены Valve и могут нарушать правила игры.
            </p>
            <p className="mt-2">
              Источник данных и превью —{" "}
              <a
                href="https://gamebanana.com/games/20948"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent)] hover:underline"
              >
                GameBanana
              </a>
              . Права на моды принадлежат их авторам.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
