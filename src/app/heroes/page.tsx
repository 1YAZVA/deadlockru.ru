import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs, PageShell, Pill } from "@/components/pages/page-shell";
import { getHeroes } from "@/lib/pages-data";
import { heroSlug } from "@/lib/slugs";

export const metadata: Metadata = {
  title: "Все герои Deadlock — каталог персонажей, роли и винрейт | Deadlock//RU",
  description:
    "Каталог всех героев Deadlock на русском: роли, типы, сложность, базовые характеристики и винрейт по реальным матчам. Переходите на страницу героя — способности, лор и статистика.",
  alternates: { canonical: "/heroes/" },
  openGraph: {
    title: "Все герои Deadlock — каталог персонажей",
    description: "Роли, типы, сложность и винрейт всех героев Deadlock по реальным матчам.",
    url: "/heroes/",
    type: "website",
  },
};

const TYPE_RU: Record<string, string> = {
  brawler: "Бойцы",
  marksman: "Стрелки",
  mystic: "Мистики",
  assassin: "Убийцы",
};

export default function HeroesIndexPage() {
  const heroes = [...getHeroes()].sort((a, b) => a.name.localeCompare(b.name));
  const url = "https://deadlockru.ru/heroes/";
  const breadcrumbLd = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Главная", item: "https://deadlockru.ru/" },
      { "@type": "ListItem", position: 2, name: "Герои", item: url },
    ],
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }} />
      <div className="container-dl py-8">
        <Breadcrumbs items={[{ href: "/", label: "Главная" }, { label: "Герои" }]} />

        <h1 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
          Герои Deadlock — все {heroes.length} персонажей
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--muted2)]">
          Полный каталог героев Deadlock на русском: тип, сложность освоения и винрейт по реальным
          матчам за последние 30 дней. Открывайте карточки персонажей, чтобы узнать способности,
          базовые характеристики, популярные предметы и историю.
        </p>

        {heroes.length === 0 ? (
          <p className="mt-8 text-sm text-[var(--muted2)]">Данные героев ещё не сгенерированы.</p>
        ) : (
          <div className="mt-5 grid grid-cols-2 gap-2 sm:mt-8 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
            {heroes.map((h, index) => (
              <Link
                key={h.id}
                prefetch={false}
                href={`/heroes/${heroSlug(h)}/`}
                className="group card-dl block overflow-hidden transition-transform hover:-translate-y-0.5"
                style={{ borderTop: `2px solid ${h.colorHex}` }}
              >
                <picture className="flex aspect-square max-h-[124px] items-center justify-center overflow-hidden bg-[#121614] sm:aspect-[280/380] sm:max-h-none">
                  <source media="(min-width: 640px)" srcSet={h.iconCard || h.iconSmall} width={280} height={380} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={h.iconSmall || h.iconCard}
                    alt={`${h.name} — герой Deadlock`}
                    width={128}
                    height={128}
                    loading={index < 2 ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-contain sm:object-cover sm:object-top transition-transform group-hover:scale-[1.02]"
                  />
                </picture>
                <div className="p-2 sm:p-3">
                  <div className="min-w-0">
                    <span className="block break-words font-display text-[13px] font-bold group-hover:text-[var(--accent)] sm:text-sm">{h.name}</span>
                    {h.nameRu ? <span className="mt-1 block break-words text-xs text-[var(--muted2)]">{h.nameRu}</span> : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Pill color={h.colorHex}>{TYPE_RU[h.heroType] ?? h.heroType}</Pill>
                    {h.stat ? <span className="text-[11px] text-[var(--muted2)]">{h.stat.winRate.toFixed(1)}% WR</span> : null}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <nav className="mt-8 grid gap-2 text-sm sm:grid-cols-3" aria-label="Полезные разделы">
          <Link href="/meta/" className="card-dl p-4 font-semibold hover:border-[var(--accent)]">Мета и тир-листы →</Link>
          <Link href="/counterpicks/" className="card-dl p-4 font-semibold hover:border-[var(--accent)]">Контрпики →</Link>
          <Link href="/player-analysis/" className="card-dl p-4 font-semibold hover:border-[var(--accent)]">Статистика игрока →</Link>
        </nav>
      </div>
    </PageShell>
  );
}
