import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, FileText, Newspaper } from "lucide-react";
import { Breadcrumbs, PageShell } from "@/components/pages/page-shell";
import { getPatches, getHeroes, getItems, type Patch } from "@/lib/pages-data";
import { patchSlug } from "@/lib/slugs";
import { buildJournal, isBalancePatch } from "@/lib/patch-journal";

export const metadata: Metadata = {
  title: "Патчи Deadlock на русском — последнее обновление и изменения героев | DeadlockRU",
  description: "Последний патч Deadlock и архив обновлений Valve на русском. Изменения героев, предметов и игровых механик, балансные правки и оригинальные заметки разработчиков.",
  alternates: { canonical: "/patches/" },
  openGraph: { title: "Патчи Deadlock на русском", description: "Последние обновления, изменения героев и предметов, архив патчей.", url: "/patches/", type: "website" },
};
function fmtDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso.slice(0,10) : d.toLocaleDateString("ru-RU", { day:"numeric", month:"long", year:"numeric" });
}
function PatchCard({ p, featured = false, archived = false }: {p: Patch; featured?: boolean; archived?: boolean}) {
  const journal = buildJournal(p,getHeroes(),getItems());
  const balance = isBalancePatch(p);
  return <Link prefetch={archived ? false : undefined} href={"/patches/"+patchSlug(p)+"/"} className={"group card-dl flex min-w-0 flex-col overflow-hidden transition-colors hover:border-[var(--accent)] " + (featured ? "border-[var(--accent)]" : "")}>
    <div className={"flex flex-1 flex-col gap-3 " + (featured ? "p-5 md:p-7" : "p-4")}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted2)]">
        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5"/> <time dateTime={p.pubDate}>{fmtDate(p.pubDate)}</time></span>
        <span className="rounded-full border border-[var(--line)] px-2 py-0.5 font-semibold text-[var(--accent)]">{balance ? "Патч" : "Новость"}</span>
        {featured && <span className="text-[var(--accent)]">Последний патч</span>}
      </div>
      <div className="flex items-start gap-4">
        {!featured && !balance && p.imageUrl && <img src={p.imageUrl} alt="" loading="lazy" className="hidden h-16 w-24 shrink-0 rounded-lg object-cover sm:block"/>}
        <h3 className={"min-w-0 font-display font-bold leading-snug break-words group-hover:text-[var(--accent)] " + (featured ? "text-2xl md:text-3xl" : "text-lg")}>{p.titleRu || p.title}</h3>
      </div>
      {journal.excerpt && !journal.partial && <p className="line-clamp-3 text-sm leading-relaxed text-[var(--muted2)]">{journal.excerpt}{journal.excerpt.length === 230 ? "…" : ""}</p>}
      {journal.partial && <p className="text-sm text-[var(--muted2)]">Архивная запись из форума Valve. Полный текст доступен в источнике.</p>}
      {journal.count > 0 && <div className="flex flex-wrap gap-2">
        {([["general","Механики"],["heroes","Герои"],["items","Предметы"]] as const).map(([id,label])=> {
          const n=journal.groups[id].reduce((sum,g)=>sum+g.changes.length,0);
          return n ? <span key={id} className="rounded-md bg-[var(--panel)] px-2 py-1 text-xs text-[var(--muted2)]">{label}: <strong className="text-[var(--ink)]">{n}</strong></span> : null;
        })}
      </div>}
      <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-[var(--accent)]">{balance?"Смотреть изменения":"Читать новость"} <ArrowRight className="h-4 w-4"/></span>
    </div>
  </Link>;
}
export default function PatchesIndexPage() {
  const patches = [...getPatches()].sort((a,b)=>(b.pubDate || "").localeCompare(a.pubDate || ""));
  const latest = patches.find(isBalancePatch);
  const recentNews = patches.find(p=>!isBalancePatch(p));
  const archive = patches.filter(p=>p.id!==latest?.id && p.id!==recentNews?.id);
  return <PageShell>
    <div className="container-dl py-8">
      <Breadcrumbs items={[{href:"/",label:"Главная"},{label:"Патчи"}]}/>
      <div className="mb-8 rounded-xl border border-[var(--line)] bg-[linear-gradient(125deg,rgba(197,165,94,.12),transparent_65%)] p-5 md:p-8">
        <p className="mb-2 text-xs font-semibold uppercase tracking-[.18em] text-[var(--accent)]">Deadlock//RU · Журнал обновлений</p>
        <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">Патчи Deadlock на русском</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-[var(--muted2)]">Следите за изменениями баланса, героями, предметами и игровыми событиями. Журнал автоматически обновляется по публикациям Valve. Русский текст, когда доступен перевод, и ссылки на оригинальные заметки.</p>
        <div className="mt-4 flex flex-wrap gap-3 text-xs text-[var(--muted2)]"><span>{patches.length} материалов в архиве</span><span>·</span><a href="#archive" className="text-[var(--accent)] hover:underline">Архив обновлений ↓</a></div>
      </div>
      {latest && <section className="mb-8"><h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold"><FileText className="h-5 w-5 text-[var(--accent)]"/>Последнее обновление баланса</h2><PatchCard p={latest} featured/></section>}
      {recentNews && <section className="mb-8"><h2 className="mb-3 flex items-center gap-2 font-display text-xl font-bold"><Newspaper className="h-5 w-5 text-[var(--accent)]"/>Последнее событие</h2><PatchCard p={recentNews}/></section>}
      <section id="archive" className="scroll-mt-24">
        <h2 className="mb-4 font-display text-xl font-bold">Архив патчей и событий</h2>
        {!patches.length ? <p className="text-sm text-[var(--muted2)]">Патчи ещё не загружены.</p> : <div className="grid gap-3 md:grid-cols-2">{archive.map(p=><PatchCard key={p.id} p={p} archived/>)}</div>}
      </section>
      <p className="mt-8 text-sm text-[var(--muted2)]"><Link className="text-[var(--accent)] hover:underline" href="/meta/">Мета героев</Link> · <Link className="text-[var(--accent)] hover:underline" href="/items/">Каталог предметов</Link></p>
    </div>
  </PageShell>;
}
