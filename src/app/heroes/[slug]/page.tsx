import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, PageShell, Pill } from "@/components/pages/page-shell";
import { getHeroDetail, getHeroes, getItems, htmlToParagraphs, type Hero } from "@/lib/pages-data";
import { heroSlug, itemSlug } from "@/lib/slugs";
import { abilityName, abilityParagraphs, heroAbilities, heroPopularItems } from "../hero-content";

export const dynamicParams = false;

const TYPE_RU: Record<string, string> = {
  brawler: "Боец",
  marksman: "Стрелок",
  mystic: "Мистик",
  assassin: "Убийца",
};

const TYPE_PLURAL: Record<string, string> = {
  brawler: "Бойцы", marksman: "Стрелки", mystic: "Мистики", assassin: "Убийцы",
};

const STAT_ROWS: { key: string; label: string }[] = [
  { key: "max_health", label: "Здоровье" },
  { key: "max_move_speed", label: "Скорость передвижения" },
  { key: "sprint_speed", label: "Ускорение (рывок)" },
  { key: "crouch_speed", label: "Скорость в приседе" },
  { key: "move_acceleration", label: "Ускорение" },
  { key: "light_melee_damage", label: "Лёгкая атака в ближнем бою" },
  { key: "heavy_melee_damage", label: "Тяжёлая атака в ближнем бою" },
  { key: "stamina", label: "Выносливость" },
  { key: "base_health_regen", label: "Регенерация здоровья" },
  { key: "weapon_power", label: "Сила оружия" },
];

const SITE_URL = "https://deadlockru.ru";
const formatInt = (n: number | null | undefined) => Number.isFinite(n) ? Math.round(n!).toLocaleString("ru-RU") : "—";
const formatPercent = (n: number | null | undefined) => Number.isFinite(n) ? `${n!.toFixed(1)}%` : "—";
const heroName = (h: Hero) => h.nameRu && h.nameRu.toLowerCase() !== h.name.toLowerCase() ? `${h.name} (${h.nameRu})` : h.name;
const typeLabel = (h: Hero) => TYPE_RU[h.heroType] ?? "Герой";
function findHero(slug: string): Hero | undefined {
  return getHeroes().find((h) => heroSlug(h) === slug);
}
function isoDate(raw?: string): string | undefined {
  if (!raw) return undefined;
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}
function dateText(date: string): string {
  return new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date));
}
function truncate(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  return `${cut.replace(/\s+\S*$/, "")}…`;
}
function shortText(hero: Hero): string {
  const abilities = heroAbilities(getHeroDetail(hero.id));
  const base = `${heroName(hero)} в Deadlock: ${typeLabel(hero).toLowerCase()}.`;
  const summary = abilities.length
    ? `${base} Способности: ${abilities.map(abilityName).join(", ")}. Характеристики и винрейт на русском.`
    : `${base} Характеристики, история персонажа и статистика матчей на русском.`;
  return truncate(summary, 158);
}

export async function generateStaticParams() {
  return getHeroes().map((h) => ({ slug: heroSlug(h) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const hero = findHero(slug);
  if (!hero) return { title: "Герой не найден | Deadlock//RU" };
  const abilities = heroAbilities(getHeroDetail(hero.id));
  const title = `${heroName(hero)} в Deadlock — ${abilities.length ? "способности, " : ""}статы и винрейт`;
  const description = shortText(hero);
  return {
    title, description,
    alternates: { canonical: `/heroes/${slug}/` },
    openGraph: {
      title, description, url: `/heroes/${slug}/`, type: "website",
      images: hero.iconCard ? [{ url: hero.iconCard, alt: `${heroName(hero)} — Deadlock` }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description, images: hero.iconCard ? [hero.iconCard] : undefined },
  };
}

export default async function HeroPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hero = findHero(slug);
  if (!hero) notFound();

  const detail = getHeroDetail(hero.id);
  const abilities = heroAbilities(detail);
  const popular = heroPopularItems(detail, getItems());
  const paragraphs = htmlToParagraphs(hero.description);
  const lore = htmlToParagraphs(hero.lore);
  const otherLore = lore.join(" ") !== paragraphs.join(" ") ? lore : [];
  const related = getHeroes()
    .filter((h) => h.id !== hero.id && h.heroType === hero.heroType)
    .sort((a, b) => a.name.localeCompare(b.name)).slice(0, 8);
  const statRows = STAT_ROWS.filter((r) => hero.startingStats?.[r.key] != null);
  const updatedAt = isoDate(hero.stat?.updatedAt);
  const extraDate = isoDate(detail?.extra?.updatedAt);
  const url = `${SITE_URL}/heroes/${slug}/`;
  const jsonLd = {
    "@context": "https://schema.org", "@graph": [
      {
        "@type": "WebPage", "@id": `${url}#webpage`, url,
        name: `${heroName(hero)} в Deadlock`, description: shortText(hero), inLanguage: "ru",
        isPartOf: { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: "Deadlock//RU", url: `${SITE_URL}/` },
        mainEntity: {
          "@type": "Thing", name: hero.name, alternateName: hero.nameRu || undefined,
          image: hero.iconCard ? new URL(hero.iconCard, SITE_URL).href : undefined,
          description: shortText(hero),
        },
        about: { "@type": "VideoGame", name: "Deadlock" },
        breadcrumb: { "@id": `${url}#breadcrumb` },
      },
      {
        "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`,
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Главная", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "Герои", item: `${SITE_URL}/heroes/` },
          { "@type": "ListItem", position: 3, name: heroName(hero), item: url },
        ],
      },
    ],
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <article className="container-dl py-6 md:py-8">
        <Breadcrumbs items={[{ href: "/", label: "Главная" }, { href: "/heroes/", label: "Герои" }, { label: hero.name }]} />
        <header className="mb-5 min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--accent)]">Герой Deadlock</p>
          <h1 className="mt-1 break-words font-display text-2xl font-bold tracking-tight sm:text-3xl">{hero.name}{hero.nameRu && hero.nameRu !== hero.name ? <span className="text-base text-[var(--muted2)] sm:text-lg"> — {hero.nameRu}</span> : null}</h1>
          <div className="mt-3 flex flex-wrap items-center gap-2"><Pill color={hero.colorHex}>{typeLabel(hero)}</Pill><Pill>Сложность: {hero.complexity}/3</Pill></div>
        </header>
        <div className="grid min-w-0 items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-8">
          <div className="flex min-w-0 flex-col gap-4">
            {/* Source selection prevents fetching a 280×380 portrait on phones. */}
            <div className="flex min-w-0 items-stretch gap-3 lg:flex-col">
              <picture className="block w-[92px] shrink-0 self-start overflow-hidden rounded-xl border bg-[var(--panel2)] sm:w-[128px] lg:w-full" style={{ borderColor: hero.colorHex }}>
                <source media="(min-width: 1024px)" srcSet={hero.iconCard || hero.iconSmall} width={280} height={380} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={hero.iconSmall || hero.iconCard} alt={`${heroName(hero)} — герой Deadlock`} width={128} height={128} decoding="async" fetchPriority="high" className="h-auto w-full object-contain" />
              </picture>
              {hero.stat ? (
                <div className="card-dl grid min-w-0 flex-1 grid-cols-2 content-center gap-2 p-2 text-center sm:gap-3 sm:p-4">
                  <div>
                    <div className="font-display text-sm font-bold sm:text-lg" style={{ color: hero.stat.winRate >= 50 ? "var(--ok)" : "var(--danger)" }}>{formatPercent(hero.stat.winRate)}</div>
                    <div className="text-xs text-[var(--muted2)]">Винрейт</div>
                  </div>
                  <div>
                    <div className="font-display text-sm font-bold sm:text-lg">{formatPercent(hero.stat.pickRate)}</div>
                    <div className="text-xs text-[var(--muted2)]">Пик-рейт</div>
                  </div>
                  <p className="col-span-2 text-[11px] text-[var(--muted2)]">За 30 дней · {formatInt(hero.stat.matches)} матчей</p>
                </div>
              ) : null}
            </div>
            <nav aria-label="Разделы героя" className="flex flex-wrap gap-2 text-sm lg:flex-col lg:gap-1.5">
              {[
                ...(abilities.length ? [{ id: "abilities", label: "Способности" }] : []),
                ...(statRows.length ? [{ id: "stats", label: "Характеристики" }] : []),
                ...(hero.stat ? [{ id: "matches", label: "Статистика" }] : []),
                ...(popular.length ? [{ id: "items", label: "Популярные предметы" }] : []),
                ...(paragraphs.length || otherLore.length ? [{ id: "lore", label: "История" }] : []),
              ].map(({id,label}) => <a key={id} href={`#${id}`} className="rounded-lg border border-[var(--line)] px-3 py-2 text-[var(--muted2)] hover:border-[var(--accent)] hover:text-[var(--ink)]">{label}</a>)}
            </nav>
          </div>

          <div className="min-w-0">
            {hero.tags?.length ? <div className="mb-3 flex flex-wrap gap-2 lg:mt-3">{hero.tags.map((t) => <Pill key={t}>{t}</Pill>)}</div> : null}
            {hero.heroRole ? <p className="border-l-2 border-[var(--accent)] pl-3 text-sm text-[var(--muted2)]">{hero.heroRole}</p> : null}

            {abilities.length ? (
              <section id="abilities" className="scroll-mt-24 mt-5">
                <h2 className="font-display text-lg font-bold">Способности {hero.nameRu || hero.name}</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {abilities.map((ability) => {
                    const title = abilityName(ability);
                    const description = abilityParagraphs(ability, hero.nameRu || hero.name);
                    return (
                      <div key={ability.className} className="card-dl min-w-0 p-4">
                        <div className="flex items-center gap-3">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {ability.image ? <img src={ability.image} alt="" width={48} height={48} loading="lazy" decoding="async" className="h-12 w-12 shrink-0 rounded-lg bg-[var(--panel2)] object-contain" /> : null}
                          <div className="min-w-0">
                            <h3 className="break-words text-sm font-bold">{title}</h3>
                            {ability.name && title !== ability.name && <span className="text-xs text-[var(--muted2)]">{ability.name}</span>}
                            {ability.abilityType === "ultimate" ? <span className="mt-1 block text-[11px] font-semibold uppercase text-[var(--accent)]">Ультимейт</span> : null}
                          </div>
                        </div>
                        <div className="mt-3 space-y-2 break-words text-sm leading-relaxed text-[var(--muted2)]">
                          {description.length ? description.map((p, index) => <p key={index}>{p}</p>) : <p>Описание пока недоступно.</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
                {extraDate ? <p className="mt-2 text-xs text-[var(--muted2)]">Данные способностей обновлены <time dateTime={extraDate}>{dateText(extraDate)}</time>.</p> : null}
              </section>
            ) : null}

            {statRows.length ? (
              <section id="stats" className="scroll-mt-24 mt-8">
                <h2 className="font-display text-lg font-bold">Базовые характеристики</h2>
                <dl className="mt-3 grid gap-x-6 text-sm sm:grid-cols-2">
                  {statRows.map((r) => <div key={r.key} className="flex min-w-0 items-baseline justify-between gap-3 border-b border-[var(--line)] py-2"><dt className="text-[var(--muted2)]">{r.label}</dt><dd className="shrink-0 font-semibold">{hero.startingStats[r.key]}</dd></div>)}
                </dl>
              </section>
            ) : null}

            {hero.stat ? (
              <section id="matches" className="scroll-mt-24 mt-8">
                <h2 className="font-display text-lg font-bold">Статистика по реальным матчам</h2>
                <p className="mt-2 text-xs text-[var(--muted2)]">Окно 30 дней, источник Deadlock API.{updatedAt ? <> Обновлено <time dateTime={updatedAt}>{dateText(updatedAt)}</time>.</> : null}</p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {[
                    { label: "Матчей", value: formatInt(hero.stat.matches) },
                    { label: "KDA", value: Number.isFinite(hero.stat.kda) ? hero.stat.kda.toFixed(2) : "—" },
                    { label: "Средние души", value: formatInt(hero.stat.avgNetWorth) },
                    { label: "Убийств (всего)", value: formatInt(hero.stat.kills) },
                    { label: "Смертей (всего)", value: formatInt(hero.stat.deaths) },
                    { label: "Помощи (всего)", value: formatInt(hero.stat.assists) },
                  ].map((s) => <div key={s.label} className="card-dl min-w-0 px-3 py-2"><div className="break-words font-display text-sm font-bold">{s.value}</div><div className="text-xs text-[var(--muted2)]">{s.label}</div></div>)}
                </div>
              </section>
            ) : null}

            {popular.length ? (
              <section id="items" className="scroll-mt-24 mt-8">
                <h2 className="font-display text-lg font-bold">Популярные предметы для {hero.name}</h2>
                <p className="mt-2 text-sm text-[var(--muted2)]">Наиболее часто встречавшиеся покупки по данным матчей. Это наблюдаемая популярность и доля побед в матчах с предметом, а не гарантированный лучший билд.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {popular.map(({item,pick}) => (
                    <Link prefetch={false} key={item.id} href={`/items/${itemSlug(item)}/`} className="card-dl group flex min-w-0 items-center gap-3 p-3 hover:border-[var(--accent)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {item.shopImage || item.image ? <img src={item.shopImage || item.image} alt="" width={44} height={44} loading="lazy" decoding="async" className="h-11 w-11 shrink-0 rounded-lg object-contain" /> : null}
                      <div className="min-w-0"><p className="break-words text-sm font-semibold group-hover:text-[var(--accent)]">{item.nameRu || item.name}</p><p className="text-xs text-[var(--muted2)]">{formatPercent(pick.winRate)} WR · {formatInt(pick.matches)} матчей</p></div>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}

            {paragraphs.length || otherLore.length ? (
              <section id="lore" className="scroll-mt-24 mt-8">
                <h2 className="font-display text-lg font-bold">История героя</h2>
                <div className="mt-3 space-y-3 break-words text-sm leading-relaxed text-[var(--ink)]">{paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
                {otherLore.length ? <details className="mt-3 rounded-lg border border-[var(--line)] p-3 text-sm"><summary className="cursor-pointer text-[var(--muted2)]">Дополнительная история персонажа</summary><div className="mt-3 space-y-3 break-words text-[var(--muted2)]">{otherLore.map((p,i) => <p key={i}>{p}</p>)}</div></details> : null}
              </section>
            ) : null}
          </div>
        </div>

        <section className="mt-10 border-t border-[var(--line)] pt-6">
          <h2 className="font-display text-lg font-bold">Больше о героях Deadlock</h2>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <Link href="/meta/" className="card-dl p-4 text-sm font-semibold hover:border-[var(--accent)]">Мета и тир-листы →</Link>
            <Link href="/counterpicks/" className="card-dl p-4 text-sm font-semibold hover:border-[var(--accent)]">Контрпики и матчапы →</Link>
            <Link href="/patches/" className="card-dl p-4 text-sm font-semibold hover:border-[var(--accent)]">Последние патчи →</Link>
          </div>
        </section>
        {related.length ? (
          <section className="mt-8">
            <h2 className="font-display text-lg font-bold">Другие герои: {TYPE_PLURAL[hero.heroType] ?? "тот же тип"}</h2>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {related.map((h) => (
                <Link prefetch={false} key={h.id} href={`/heroes/${heroSlug(h)}/`} className="group card-dl flex min-w-0 items-center gap-2 p-2 transition-colors hover:border-[var(--accent)] sm:gap-3 sm:p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={h.iconSmall} alt="" width={40} height={40} loading="lazy" decoding="async" className="h-9 w-9 shrink-0 rounded-md object-cover sm:h-10 sm:w-10" />
                  <span className="min-w-0"><span className="block break-words text-sm font-semibold group-hover:text-[var(--accent)]">{h.name}</span>{h.nameRu ? <span className="block break-words text-xs text-[var(--muted2)]">{h.nameRu}</span> : null}</span>
                </Link>
              ))}
            </div>
          </section>
        ) : null}
        <div className="mt-8 flex flex-wrap gap-4 text-sm"><Link href="/heroes/" className="text-[var(--accent)] hover:text-[var(--ink)]">← Все герои</Link><Link href="/" className="text-[var(--muted2)] hover:text-[var(--ink)]">На портал Deadlock//RU</Link></div>
      </article>
    </PageShell>
  );
}
