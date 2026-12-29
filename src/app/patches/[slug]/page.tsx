import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, PageShell } from "@/components/pages/page-shell";
import { getPatches, getHeroes, getItems, sanitizeHtml, type Patch } from "@/lib/pages-data";
import { patchSlug } from "@/lib/slugs";
import { ShareButtons } from "@/components/site/share-buttons";
import { PatchBreakdown } from "@/components/pages/patch-journal";
import { buildJournal, isBalancePatch } from "@/lib/patch-journal";
import { Telegram } from "@/components/site/icons";

export const dynamicParams = false;

const SITE = "https://deadlockru.ru";

function findPatch(slug: string): Patch | undefined {
  return getPatches().find((p) => patchSlug(p) === slug);
}

function plain(html?: string | null): string {
  return String(html ?? "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
}

export async function generateStaticParams() {
  return getPatches().map((p) => ({ slug: patchSlug(p) }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const patch = findPatch(slug);
  if (!patch) return { title: "Патч не найден | Deadlock//RU" };

  const title = `${patch.titleRu || patch.title} — Deadlock`;
  const description = plain(patch.contentRu || patch.content).slice(0, 300) || "Обновление Deadlock от Valve.";

  return {
    title,
    description,
    alternates: { canonical: `/patches/${slug}/` },
    openGraph: {
      title,
      description,
      url: `/patches/${slug}/`,
      type: "article",
      publishedTime: patch.pubDate,
      images: patch.imageUrl ? [{ url: patch.imageUrl }] : undefined,
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function PatchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const patch = findPatch(slug);
  if (!patch) notFound();

  const patches = [...getPatches()].sort((a, b) => (b.pubDate || "").localeCompare(a.pubDate || ""));
  const idx = patches.findIndex((p) => p.id === patch.id);
  const prev = idx > 0 ? patches[idx - 1] : null;
  const next = idx >= 0 && idx < patches.length - 1 ? patches[idx + 1] : null;

  const body = sanitizeHtml(patch.contentRu || patch.content);
  const journal = buildJournal(patch, getHeroes(), getItems());
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: patch.titleRu || patch.title,
    datePublished: patch.pubDate,
    dateModified: patch.pubDate,
    inLanguage: patch.contentRu ? "ru" : "en",
    mainEntityOfPage: `https://deadlockru.ru/patches/${slug}/`,
    author: { "@type": "Organization", name: "Valve" },
    publisher: { "@type": "Organization", name: "Deadlock//RU" },
  };

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className="container-dl py-8">
        <Breadcrumbs
          items={[
            { href: "/", label: "Главная" },
            { href: "/patches/", label: "Патчи" },
            { label: fmtDate(patch.pubDate) },
          ]}
        />

        <article className="mx-auto max-w-6xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted2)]">
            <time dateTime={patch.pubDate}>{fmtDate(patch.pubDate)}</time>
            {isBalancePatch(patch) ? (
              <span className="rounded border border-[var(--accent)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--accent)]">
                патч
              </span>
            ) : null}
            <span>· источник: Valve</span>
            <span>· {patch.contentRu ? "На русском" : "Оригинал (EN)"}</span>
          </div>

          <h1 className="mb-6 mt-3 font-display text-3xl font-bold leading-tight tracking-tight md:text-3xl">
            {patch.titleRu || patch.title}
          </h1>

          <PatchBreakdown journal={journal}/>
          {journal.partial && <aside className="card-dl mt-5 border-[var(--accent)] p-4 text-sm text-[var(--muted2)]">Это архивная выдержка, а не полный патч. Оригинальная запись доступна по ссылке ниже.</aside>}
          <div id="full-patch" className="mt-8 scroll-mt-24">
            <h2 className="mb-4 font-display text-xl font-bold">{journal.partial ? "Текст архивной записи" : "Полный текст обновления"}</h2>
            <div className="card-dl patch-content p-4 md:p-6"
                 dangerouslySetInnerHTML={{ __html: body }} />
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-[var(--line)] pt-5 text-sm">
            <a
              href={patch.link}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--muted2)] transition-colors hover:text-[var(--ink)]"
            >
              {patch.source === "steam" ? "Оригинал в Steam ↗" : "Оригинал на форуме Valve ↗"}
            </a>
            <Link href="/patches/" className="text-[var(--accent)] hover:text-[var(--ink)]">
              ← Все патчи
            </Link>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <span className="text-xs text-[var(--muted2)]">Поделиться:</span>
            <ShareButtons url={`${SITE}/patches/${slug}/`} title={patch.titleRu || patch.title} />
          </div>

          <a
            href="https://t.me/Deadlockruru"
            target="_blank"
            rel="noopener noreferrer"
            className="card-dl mt-8 flex items-center gap-3 p-4 transition-colors hover:border-[var(--accent)]"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--line)] text-[var(--accent)]">
              <Telegram className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-sm font-bold">Патчи и мета — в Telegram</span>
              <span className="mt-0.5 block text-xs text-[var(--muted2)]">
                Канал Deadlock//RU: новые патчи публикуются автоматически после выхода.
              </span>
            </span>
            <span className="shrink-0 text-xs font-semibold text-[var(--accent)]">Подписаться →</span>
          </a>

          <nav className="mt-8 grid gap-3 sm:grid-cols-2" aria-label="Соседние патчи">
            {prev ? (
              <Link href={`/patches/${patchSlug(prev)}/`} className="card-dl p-3 transition-colors hover:border-[var(--accent)]">
                <span className="block text-[11px] text-[var(--muted2)]">← Новее</span>
                <span className="mt-0.5 block text-sm font-semibold">{prev.titleRu || prev.title}</span>
              </Link>
            ) : (
              <span />
            )}
            {next ? (
              <Link href={`/patches/${patchSlug(next)}/`} className="card-dl p-3 text-right transition-colors hover:border-[var(--accent)]">
                <span className="block text-[11px] text-[var(--muted2)]">Старее →</span>
                <span className="mt-0.5 block text-sm font-semibold">{next.titleRu || next.title}</span>
              </Link>
            ) : null}
          </nav>
        </article>
      </div>
    </PageShell>
  );
}
