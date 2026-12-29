import Link from "next/link";
import { PORTAL_ROUTES } from "@/lib/portal-seo";

export function PortalDirectory() {
  const links = [
    { href: "/heroes/", title: "Все герои Deadlock" },
    { href: "/items/", title: "Предметы и магазин Deadlock" },
    { href: "/patches/", title: "Патчи и обновления Deadlock" },
    { href: "/mod-manager/", title: "DeadlockRU Mod Manager — скачать" },
    ...PORTAL_ROUTES.map(route => ({ href: `/${route.slug}/`, title: route.title.split(" — ")[0] })),
  ];
  return (
    <nav className="container-dl py-6" aria-label="Разделы портала">
      <h2 className="mb-3 text-lg font-bold">Разделы Deadlock//RU</h2>
      <div className="flex flex-wrap gap-2">
        {links.map(link => <Link className="rounded-full border border-[var(--line)] px-3 py-1.5 text-sm text-[var(--muted2)] hover:text-[var(--accent)]" key={link.href} href={link.href} prefetch={false}>{link.title}</Link>)}
      </div>
    </nav>
  );
}
