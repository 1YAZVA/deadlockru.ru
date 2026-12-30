/**
 * Оболочка статических страниц (герои/предметы/патчи): шапка с настоящими
 * ссылками, контент, общий футер портала. Серверный компонент — отдаётся
 * готовым HTML, без ожидания JS.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteFooter } from "@/components/site/footer";
import { StaticPageHeader } from "@/components/site/header";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { LiveOnline } from "@/lib/live-online";

function getInitialOnline(): LiveOnline | null {
  try {
    const data = JSON.parse(readFileSync(path.join(process.cwd(), "public", "api", "state.json"), "utf8"));
    return data.online && Number.isFinite(data.online.count) && Number.isFinite(Date.parse(data.online.at)) ? data.online : null;
  } catch { return null; }
}

export function PageShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <StaticPageHeader initialOnline={getInitialOnline()} />

      <main className="flex-1 pb-10">{children}</main>

      <SiteFooter lastSyncAt={null} />
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Хлебные крошки" className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted2)]">
      {items.map((it, i) => (
        <span key={`${it.label}-${i}`} className="inline-flex items-center gap-1.5">
          {i > 0 ? <span aria-hidden>/</span> : null}
          {it.href ? (
            <Link href={it.href} className="transition-colors hover:text-[var(--ink)]">
              {it.label}
            </Link>
          ) : (
            <span className="text-[var(--ink)]">{it.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function Pill({ children, color }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
      style={{
        borderColor: color ? `${color}66` : "var(--line)",
        color: color || "var(--muted2)",
        background: color ? `${color}14` : "transparent",
      }}
    >
      {children}
    </span>
  );
}
