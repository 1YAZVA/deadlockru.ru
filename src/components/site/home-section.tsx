"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { ArrowRight, Radio, RefreshCw, Swords, Trophy, Users, Zap, BookOpen, Wrench, ShoppingBag, Shield, Blocks, Newspaper, Crosshair, Calculator, Compass, TrendingUp, ChartNoAxesColumn, Play, Pause } from "lucide-react";
import type { HeroRow, MetaResponse, PatchHeadline, StateData } from "@/lib/site";
import { fmtInt, HERO_TYPE_RU, wrColor } from "@/lib/site";
import { heroSlug, patchSlug } from "@/lib/slugs";
import { HeroIcon, StatCard, WrBar, SectionHeader } from "./shared";
import type { TabKey } from "./header";

const Roulette = dynamic(() => import("./roulette").then((m) => m.Roulette), {
  ssr: false,
  loading: () => <div className="card-dl flex min-h-48 items-center justify-center p-8 text-sm text-[var(--muted2)]" role="status">Загрузка рулетки…</div>,
});
const OnlineChart = dynamic(() => import("./online-chart").then((m) => m.OnlineChart), {
  ssr: false,
  loading: () => <div className="flex h-44 items-center justify-center text-xs text-[var(--muted2)]" role="status">Загрузка графика…</div>,
});

/** Keep costly interactive widgets off the critical loading path, not their actual content. */
function NearViewport({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const [ready, setReady] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current || ready) return;
    if (!("IntersectionObserver" in window)) { setReady(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setReady(true); observer.disconnect(); }
    }, { rootMargin: "280px" });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ready]);
  return <div ref={ref}>{ready ? children : fallback}</div>;
}

const dateLabel = (iso?: string | null) => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  return new Intl.DateTimeFormat("ru-RU", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(iso));
};

const measurementLabel = (iso?: string | null) => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "—";
  return new Intl.DateTimeFormat("ru-RU", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso)) + " UTC";
};

function PatchCard({ patch, newest }: { patch: PatchHeadline | null; newest: PatchHeadline | null }) {
  return (
    <aside className="relative min-w-0 overflow-hidden rounded-2xl border border-[#c8a96a55] bg-[#0d1110e8] p-5 shadow-2xl sm:p-6" aria-label="Обновления игры">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--accent)]"><Newspaper size={15} aria-hidden /> Последний патч</p>
        {patch && <time className="shrink-0 text-[11px] text-[var(--muted2)]" dateTime={patch.pubDate}>{dateLabel(patch.pubDate)}</time>}
      </div>
      {patch ? (
        <>
          <h2 className="mt-3 break-words font-display text-xl font-bold leading-snug text-[var(--ink)] sm:text-2xl">{patch.title}</h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--muted2)]">Все изменения, герои, предметы и механики в журнале обновлений.</p>
          <a href={`/patches/${patchSlug(patch)}/`} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[#0d1110] transition-colors hover:bg-[#e2c48a]">Читать патч <ArrowRight size={16} aria-hidden /></a>
        </>
      ) : <p className="mt-3 text-sm text-[var(--muted2)]">Последний балансный патч пока не загружен. Все опубликованные обновления доступны в журнале.</p>}
      {newest && newest.id !== patch?.id && (
        <a href={`/patches/${patchSlug(newest)}/`} className="group mt-5 flex min-w-0 items-center gap-3 border-t border-[var(--line)] pt-4 text-left">
          <span className="min-w-0 flex-1"><span className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--muted2)]">Свежая новость · {dateLabel(newest.pubDate)}</span><span className="mt-1 block break-words text-sm font-medium group-hover:text-[var(--accent)]">{newest.title}</span></span>
          <ArrowRight className="shrink-0 text-[var(--accent)]" size={17} aria-hidden />
        </a>
      )}
      <a href="/patches/" className="mt-4 inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline">Все патчи и новости <ArrowRight size={13} aria-hidden /></a>
    </aside>
  );
}

type HeroRanking = { hero: HeroRow; heroId: number; winRate: number; pickRate: number; matches: number; updatedAt?: string };

function Rankings({ list, by, title }: { list: HeroRanking[]; by: "winRate" | "pickRate"; title: string }) {
  const pick = by === "pickRate";
  return (
    <article className="card-dl min-w-0 p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-display text-base font-bold"><span className={pick ? "text-[var(--spirit)]" : "text-[var(--ok)]"}>{pick ? <Users size={19} aria-hidden /> : <TrendingUp size={19} aria-hidden />}</span>{title}</h3>
        <span className="text-[11px] text-[var(--muted2)]">{pick ? "По частоте выбора" : "По доле побед"}</span>
      </div>
      {list.length === 0 ? <p className="flex min-h-32 items-center justify-center text-center text-sm text-[var(--muted2)]">Недостаточно данных статистики.<br />Проверьте раздел меты позже.</p> : (
        <ol className="space-y-1">
          {list.map((m, i) => <li key={m.hero.id}>
            <a href={`/heroes/${heroSlug(m.hero)}/`} className="group flex min-h-[56px] min-w-0 items-center gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-[var(--accent-hover)] sm:gap-3 sm:px-2">
              <span aria-label={`Место ${i + 1}`}
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border font-display text-sm font-bold tabular-nums sm:h-9 sm:w-9 sm:text-base ${i === 0 ? "border-[#c8a96a88] bg-[#c8a96a22] text-[#e2c48a]" : i === 1 ? "border-[#aab8c488] bg-[#aab8c41a] text-[#c8d3dd]" : i === 2 ? "border-[#bd875788] bg-[#bd87571a] text-[#d9a871]" : "border-[var(--line)] bg-[var(--panel2)] text-[var(--muted2)]"}`}>
                {i + 1}
              </span>
              <HeroIcon hero={m.hero} size={38} rounded={7} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold group-hover:text-[var(--accent)]">{m.hero.nameRu || m.hero.name}</span>
                <span className="mt-0.5 block truncate text-[11px] text-[var(--muted2)]">{fmtInt(m.matches)} матчей</span>
              </span>
              <div className="w-[5.2rem] shrink-0 text-right sm:w-[6.5rem]">
                <span className="block text-sm font-bold tabular-nums" style={{ color: pick ? "var(--spirit)" : wrColor(m.winRate) }}>{m[by].toFixed(1)}%</span>
                {!pick && <WrBar wr={m.winRate} />}
                {pick && <span className="block text-[10px] text-[var(--muted2)]">доля выбора</span>}
              </div>
            </a>
          </li>)}
        </ol>
      )}
    </article>
  );
}

const QUICK_LINKS = [
  { href: "/heroes/", icon: Users, tone: "var(--spirit)", title: "Герои", desc: "Роли, характеристики и способности" },
  { href: "/items/", icon: ShoppingBag, tone: "var(--weapon)", title: "Предметы", desc: "Магазин с ценами и свойствами" },
  { href: "/counterpicks/", icon: Crosshair, tone: "var(--danger)", title: "Контрпики", desc: "Подбор героя против соперников" },
  { href: "/player-analysis/", icon: ChartNoAxesColumn, tone: "var(--vitality)", title: "Статистика игрока", desc: "Матчи, ранг и личная аналитика" },
  { href: "/build-calculator/", icon: Calculator, tone: "var(--accent)", title: "Калькулятор билдов", desc: "Сравнение сборок и урона" },
  { href: "/guides/", icon: BookOpen, tone: "var(--accent)", title: "Гайды", desc: "Советы по героям и игре" },
];

const MORE_LINKS = [
  { href: "/mods/", icon: Blocks, title: "Моды", desc: "Каталог модификаций с фильтрами" },
  { href: "/leaderboard/", icon: Trophy, title: "Лидерборд", desc: "Рейтинг игроков по пяти регионам" },
  { href: "/esports/", icon: Shield, title: "Киберспорт", desc: "Турниры, команды и матчи" },
  { href: "/commands/", icon: Wrench, title: "Команды", desc: "Консольные команды и настройки" },
];

// Интро показываем один раз за открытие страницы, как раньше.
let introPlayed = false;

type OnlineRange = "24h" | "7d" | "30d";
const RANGE_MS: Record<OnlineRange, number> = { "24h": 24 * 3600_000, "7d": 7 * 24 * 3600_000, "30d": 30 * 24 * 3600_000 };

export function HomeSection({ state, heroes, meta, onNavigate, onOpenHero }: {
  state: StateData | null;
  heroes: HeroRow[];
  meta: MetaResponse | null;
  onNavigate: (t: TabKey) => void;
  onOpenHero: (heroId: number) => void;
}) {
  const heroById = useMemo(() => new Map(heroes.map(h => [h.id, h])), [heroes]);
  const rankings = useMemo(() => {
    const rows = new Map<number, HeroRanking>();
    const add = (r: Omit<HeroRanking, "hero">) => {
      const hero = heroById.get(r.heroId);
      if (hero && r.matches > 0 && Number.isFinite(r.winRate) && Number.isFinite(r.pickRate)) rows.set(r.heroId, { ...r, hero });
    };
    // Full hero statistics, then current meta rows take precedence if available.
    for (const hero of heroes) if (hero.stat) add(hero.stat);
    for (const row of meta?.rows ?? []) add(row);
    // A cached state top-list supports winrate fallback, but never pretends to be a full popularity ranking.
    const fullRows = [...rows.values()];
    const pick = fullRows.length > 1 ? [...fullRows].sort((a, b) => b.pickRate - a.pickRate || b.matches - a.matches || a.heroId - b.heroId).slice(0, 5) : [];
    if (!rows.size) for (const row of state?.topMeta ?? []) add(row);
    const win = [...rows.values()].sort((a, b) => b.winRate - a.winRate || b.matches - a.matches || a.heroId - b.heroId).slice(0, 5);
    const latestAt = meta?.updatedAt || fullRows.map(r => r.updatedAt || "").sort().pop() || null;
    return { pick, win, latestAt };
  }, [heroes, heroById, meta, state?.topMeta]);

  const patch = state?.latestBalancePatch ?? (state?.latestPatch?.isPatch ? state.latestPatch : null);
  const [video, setVideo] = useState(false);
  const [intro, setIntro] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const manualVideo = useRef(false);
  const [range, setRange] = useState<OnlineRange>("24h");
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const timer = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(timer); }, []);
  const matchAt = Date.parse(state?.activeMatchesAt || "");
  const freshMatches = now > 0 && Number.isFinite(matchAt) && now - matchAt >= -60_000 && now - matchAt <= 10 * 60_000;

  // Сначала готовая страница и постер, затем прежняя заставка на ПК.
  // Не тратим трафик на телефонах, медленном интернете и в режиме
  // уменьшения движения. Ручная остановка отменяет отложенный автозапуск.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      timer = setTimeout(() => {
        if (manualVideo.current || !media.matches || connection?.saveData || /^(slow-)?2g$/.test(connection?.effectiveType ?? "")) return;
        const probe = document.createElement("video");
        if (!probe.canPlayType("video/webm")) return;
        setIntro(!introPlayed);
        introPlayed = true;
        setVideoReady(false);
        setVideo(true);
      }, 650);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (timer) clearTimeout(timer);
    };
  }, []);
  const toggleVideo = () => {
    manualVideo.current = true;
    setVideoError(false);
    setVideoReady(false);
    if (!video) {
      setIntro(!introPlayed);
      introPlayed = true;
    }
    setVideo(!video);
  };

  useEffect(() => {
    if (!video) return;
    const media = window.matchMedia("(min-width: 768px) and (prefers-reduced-motion: no-preference)");
    if (!media.matches) { setVideo(false); return; }
    const stop = () => { if (!media.matches) setVideo(false); };
    media.addEventListener("change", stop);
    return () => media.removeEventListener("change", stop);
  }, [video]);

  const online = useMemo(() => {
    const pts = (state?.onlineHistory ?? []).map(p => ({ at: Date.parse(p.at), v: p.count })).filter(p => Number.isFinite(p.at));
    // Use the last snapshot for a deterministic SSR range and label its timestamp.
    const latest = pts.reduce((at, p) => Math.max(at, p.at), 0);
    const since = latest - RANGE_MS[range];
    const win = pts.filter(p => p.at >= since);
    const bucketMs = range === "24h" ? 0 : range === "7d" ? 3600_000 : 3 * 3600_000;
    let out: { t: string; v: number; at: number }[] = [];
    if (!bucketMs) out = win.map(p => ({ ...p, t: new Date(p.at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }) }));
    else {
      const acc = new Map<number, { s: number; n: number }>();
      for (const p of win) {
        const key = Math.floor(p.at / bucketMs) * bucketMs;
        const a = acc.get(key) ?? { s: 0, n: 0 };
        a.s += p.v; a.n += 1; acc.set(key, a);
      }
      out = [...acc.entries()].sort((a, b) => a[0] - b[0]).map(([at, a]) => ({ at, v: Math.round(a.s / a.n), t: range === "7d" ? new Date(at).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }) + " " + new Date(at).toLocaleTimeString("ru-RU", { hour: "2-digit" }) + "ч" : new Date(at).toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }) }));
      if (out.length <= 1) out = win.map(p => ({ ...p, t: new Date(p.at).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) }));
    }
    return { data: out, measured: pts.length };
  }, [state?.onlineHistory, range]);
  const syncAt = Object.values(state?.sync ?? {}).map(v => v?.at || "").sort().pop() || null;

  return (
    <section>
      <div className="relative overflow-hidden border-b border-[var(--line)]">
        <div className="hero-bg-dl absolute inset-0" aria-hidden />
        {/* Сначала постер; видео на ПК после готовности страницы. */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <img src="/img/hero-poster.jpg" alt="" className={`h-full w-full object-cover object-[center_30%] ${video && videoReady ? "opacity-0" : "opacity-40"}`} fetchPriority="high" />
          {video && <video
            key={intro ? "intro" : "loop"}
            src={intro ? "/video/hero-intro.webm" : "/video/hero-loop.webm"}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-500 ${videoReady ? "opacity-100" : "opacity-0"}`}
            autoPlay muted loop={!intro} playsInline preload="auto"
            onPlaying={() => setVideoReady(true)}
            onEnded={() => { if (intro) { setVideoReady(false); setIntro(false); } }}
            onError={() => {
              setVideoReady(false);
              if (intro) setIntro(false);
              else { setVideo(false); setVideoError(true); }
            }}
          />}
          <div className="absolute inset-0 bg-gradient-to-b from-[#10161344] via-[#10161399] to-[#0d1110] md:bg-gradient-to-r md:from-[#0d1110f2] md:via-[#0d111099] md:to-[#0d111055]" />
        </div>
        <div className="container-dl relative">
          <div className="grid items-center gap-7 py-9 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-10 md:py-14 lg:py-16">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[#0d1110bf] px-3 py-1.5 text-xs font-medium text-[var(--muted2)]"><span className="dot-dl" /> Русскоязычный портал сообщества</p>
              <h1 className="hero-title-dl mt-5 font-deco text-[clamp(2.5rem,7vw,4.6rem)] leading-[1.05]">Deadlock<span className="font-display text-[0.6em] font-bold tracking-tight text-[var(--ink)]">//RU</span></h1>
              <p className="mt-4 max-w-xl font-display text-xl font-semibold text-[var(--ink)] md:text-2xl">Всё для следующего матча</p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#d3d5cf] sm:text-base">Актуальная мета, русские патчи, герои, предметы, гайды и инструменты. Статистика реальных матчей обновляется автоматически.</p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <a href="/heroes/" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[#0d1110] transition-colors hover:bg-[#e2c48a]"><Users size={17} aria-hidden /> Выбрать героя <ArrowRight size={16} aria-hidden /></a>
                <a href="/meta/" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#c8a96a88] bg-[#0d1110ac] px-4 py-2 text-sm font-semibold text-[var(--ink)] hover:border-[var(--accent)]"><TrendingUp size={17} aria-hidden /> Смотреть мету</a>
                <a href="#roulette" className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[var(--line)] bg-[#0d1110ac] px-4 py-2 text-sm text-[var(--ink)] hover:border-[var(--accent)]"><Compass size={17} aria-hidden /> Рулетка</a>
              </div>
              <div className="mt-5 hidden items-center gap-2 text-[11px] text-[var(--muted2)] motion-safe:md:flex">
                <button type="button" className="inline-flex min-h-8 items-center gap-1.5 hover:text-[var(--accent)]" aria-pressed={video} onClick={toggleVideo}>{video ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}{video ? "Остановить анимацию фона" : "Включить анимацию фона"}</button>
                {videoError && <span role="status">Видео недоступно</span>}
              </div>
            </div>
            <PatchCard patch={patch} newest={state?.latestPatch ?? null} />
          </div>
          <div className="grid grid-cols-2 gap-2 pb-5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            <StatCard label="Онлайн Steam" live={Boolean(state?.online)} value={state?.online ? fmtInt(state.online.count) : "—"} sub={state?.online ? `${measurementLabel(state.online.at)}${state.online.peak ? ` · пик: ${fmtInt(state.online.peak)}` : ""}` : "нет свежего замера"} color="var(--ok)" />
            <StatCard label={freshMatches ? "Матчей идёт" : "Матчи · снимок"} value={state?.counts.activeMatches ? fmtInt(state.counts.activeMatches) : "—"} sub={freshMatches ? "в активной выборке" : "по последнему снимку"} color="var(--danger)" />
            <StatCard label="Героев" value={state ? fmtInt(state.counts.heroes) : "—"} sub="каталог и статы" color="var(--spirit)" onClick={() => onNavigate("heroes")} />
            <StatCard label="Предметов" value={state ? fmtInt(state.counts.items) : "—"} sub="игровой магазин" color="var(--weapon)" onClick={() => onNavigate("items")} />
            <StatCard label="В рейтинге" value={state ? fmtInt(state.counts.leaderboardPlayers) : "—"} sub="5 регионов" color="var(--accent)" onClick={() => onNavigate("leaderboard")} />
            <StatCard label="Патчей и новостей" value={state ? fmtInt(state.counts.patches) : "—"} sub="журнал обновлений" color="var(--vitality)" onClick={() => onNavigate("news")} />
          </div>
        </div>
      </div>

      <div className="container-dl">
        <section className="mt-7" aria-label="Быстрый доступ">
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="font-display text-lg font-bold">Быстрый доступ</h2><a href="/tools/" className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline">Все инструменты <ArrowRight size={14} aria-hidden /></a></div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
            {QUICK_LINKS.map(({ href, icon: Icon, tone, title, desc }) => <a key={href} href={href} className="card-dl group flex min-w-0 flex-col gap-2 p-3 transition-colors hover:border-[var(--accent)] sm:p-4">
              <div className="flex items-center justify-between gap-2"><Icon size={21} style={{ color: tone }} aria-hidden /><ArrowRight size={14} className="shrink-0 text-[var(--muted2)] group-hover:text-[var(--accent)]" aria-hidden /></div>
              <h3 className="break-words text-sm font-bold leading-snug">{title}</h3><p className="text-xs leading-relaxed text-[var(--muted2)]">{desc}</p>
            </a>)}
          </div>
        </section>

        <section className="mt-8" aria-labelledby="home-meta-title">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div><p className="text-[11px] font-bold uppercase tracking-[0.15em] text-[var(--accent)]">Статистика реальных матчей</p><h2 id="home-meta-title" className="mt-1 font-display text-xl font-bold sm:text-2xl">Актуальная мета Deadlock</h2><p className="mt-1 text-xs text-[var(--muted2)]">{rankings.latestAt ? `Данные на ${dateLabel(rankings.latestAt)}` : "Последние доступные данные"} · высокий винрейт сам по себе не гарантирует победу.</p></div>
            <a href="/meta/" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[var(--line)] px-3 text-xs font-semibold text-[var(--accent)] hover:border-[var(--accent)]">Вся мета <ArrowRight size={15} aria-hidden /></a>
          </div>
          <div className="grid gap-3 lg:grid-cols-2">
            <Rankings title="Лидеры по победам" by="winRate" list={rankings.win} />
            <Rankings title="Популярные герои" by="pickRate" list={rankings.pick} />
          </div>
        </section>

        <section id="roulette" className="mt-8 scroll-mt-24" aria-label="Рулетка выбора героя">
          <NearViewport fallback={<div className="card-dl flex min-h-48 flex-col items-center justify-center gap-2 p-6 text-center"><Compass className="text-[var(--accent)]" size={26} aria-hidden /><h2 className="font-display text-lg font-bold">Кем играть?</h2><p className="text-sm text-[var(--muted2)]" role="status">Загрузка рулетки героев и билдов…</p></div>}>
            <Roulette heroes={heroes} meta={meta} onOpenHero={onOpenHero} onNavigate={onNavigate} />
          </NearViewport>
        </section>

        {state && state.activeMatches.length > 0 && <section className="mt-8" aria-label="Активные матчи">
          <div className="mb-3 flex items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-display text-lg font-bold"><Swords size={19} className="text-[var(--accent)]" aria-hidden /> Активные матчи</h2><span className="text-xs text-[var(--muted2)]">{freshMatches ? `Замер: ${measurementLabel(state.activeMatchesAt)}` : "Не подтверждено сейчас · последний снимок"}</span></div>
          <div className="flex min-w-0 gap-2 overflow-x-auto pb-2">
            {state.activeMatches.slice(0, 6).map(m => <div key={m.id} className="card-dl shrink-0 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-[var(--muted2)]">
                {freshMatches ? <span className="live-pill"><span aria-hidden className="h-2 w-2 rounded-full bg-[var(--danger)] motion-safe:animate-pulse" /> LIVE</span> : <span className="rounded-full border border-[var(--line)] px-2 py-0.5 text-[10px]">СНИМОК</span>}
                <span>Матч #{m.id}</span><b className="text-[var(--ink)]">{freshMatches ? "Идёт" : "На момент замера:"} {m.min} мин.</b>
              </div>
              <div className="flex items-center gap-1">{m.a.slice(0, 6).map((id, i) => <HeroIcon key={`a${i}`} hero={heroById.get(id)} size={21} rounded={4} />)}<Swords size={14} className="mx-1 text-[var(--accent)]" aria-hidden />{m.b.slice(0, 6).map((id, i) => <HeroIcon key={`b${i}`} hero={heroById.get(id)} size={21} rounded={4} />)}</div>
            </div>)}
          </div>
        </section>}

        <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
          <section className="card-dl min-w-0 p-4 sm:p-5" aria-label="График онлайна Steam">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 font-display text-base font-bold"><Radio size={18} className="text-[var(--ok)]" aria-hidden /> Онлайн в Steam</h2><span className="font-display text-xl font-bold tabular-nums">{state?.online ? fmtInt(state.online.count) : "—"}</span></div>
            <div className="mb-3 inline-flex max-w-full rounded-full border border-[var(--line)] bg-[var(--panel2)] p-1">
              {([{ k: "24h", l: "24 часа" }, { k: "7d", l: "7 дней" }, { k: "30d", l: "30 дней" }] as {k:OnlineRange;l:string}[]).map(({k,l}) => <button key={k} type="button" aria-pressed={range === k} onClick={() => setRange(k)} className={`min-h-8 rounded-full px-3 text-xs transition-colors ${range === k ? "bg-[var(--accent)] font-semibold text-[#0D1110]" : "text-[var(--muted2)] hover:text-[var(--ink)]"}`}>{l}</button>)}
            </div>
            {online.data.length > 1 ? <NearViewport fallback={<div className="h-44" aria-hidden />}><div className="h-44"><OnlineChart data={online.data} peak={state?.online?.peak ?? null} /></div></NearViewport> : <div className="flex h-44 items-center justify-center rounded-lg border border-dashed border-[var(--line)] bg-[var(--panel2)] px-6 text-center text-xs text-[var(--muted2)]">Недостаточно замеров для этого периода. Накоплено {fmtInt(online.measured)} замеров.</div>}
            <p className="mt-3 text-xs leading-relaxed text-[var(--muted2)]">Источник: официальная статистика Steam. {state?.online ? `Последний замер: ${measurementLabel(state.online.at)}.` : "Свежий замер пока недоступен."} {range === "24h" ? "Каждый замер" : range === "7d" ? "Среднее за час" : "Среднее за 3 часа"}.</p>
          </section>
          <section className="card-dl min-w-0 p-4 sm:p-5" aria-label="Другие разделы портала">
            <h2 className="mb-3 font-display text-base font-bold">Другие разделы</h2>
            <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
              {MORE_LINKS.map(({href, icon: Icon, title, desc}) => <li key={href} className="min-w-0"><a href={href} className="group flex min-h-12 items-center gap-3 rounded-lg border border-transparent p-2 hover:border-[var(--line)] hover:bg-[var(--panel2)]"><Icon size={19} className="shrink-0 text-[var(--accent)]" aria-hidden /><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{title}</span><span className="block text-xs text-[var(--muted2)]">{desc}</span></span><ArrowRight size={14} className="shrink-0 text-[var(--muted2)] group-hover:text-[var(--accent)]" aria-hidden /></a></li>)}
            </ul>
          </section>
        </div>

        <section className="my-10">
          <SectionHeader kicker="Автоматизация" title="Портал живёт сам" lead="Данные игры и новости синхронизируются по расписанию. История и источники доступны в соответствующих разделах." />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[{ icon: RefreshCw, t: "Обновления данных", d: "Онлайн, патчи, герои, предметы и статистика матчей." }, { icon: Zap, t: "Автоматический сбор", d: "Задачи обновления работают по расписанию." }, { icon: Trophy, t: "5 регионов рейтинга", d: "Европа, обе Америки, Азия и Океания." }, { icon: Swords, t: "Статистика матчей", d: "Метрики героев и выборки реальных матчей с числом наблюдений." }].map(({icon: Icon,t,d}) => <div className="card-dl p-4" key={t}><Icon size={20} className="text-[var(--accent)]" aria-hidden /><h3 className="mt-2 text-sm font-bold">{t}</h3><p className="mt-1 text-xs leading-relaxed text-[var(--muted2)]">{d}</p></div>)}
          </div>
          <div className="mt-5 flex justify-center"><span className="rounded-full border border-[var(--line)] bg-[var(--panel)] px-3 py-1 text-xs text-[var(--muted2)]">Последний цикл данных: {measurementLabel(syncAt)}</span></div>
        </section>
      </div>
    </section>
  );
}

export function heroTypeLabel(t: string) { return HERO_TYPE_RU[t]?.label ?? "Герой"; }
