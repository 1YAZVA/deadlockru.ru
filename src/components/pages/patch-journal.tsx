import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, FileText, ShieldCheck, Sword, Users, Wrench } from "lucide-react";
import type { ChangeTone, Journal, JournalCategory } from "@/lib/patch-journal";

const sections = [
  { id: "general", name: "Игровые механики", Icon: Wrench },
  { id: "heroes", name: "Герои", Icon: Users },
  { id: "items", name: "Предметы", Icon: Sword },
] as const;
const tones: Record<ChangeTone, { label: string; color: string; Icon: typeof ArrowUp }> = {
  buff: { label: "Усиление", color: "var(--ok)", Icon: ArrowUp },
  nerf: { label: "Ослабление", color: "#f18b88", Icon: ArrowDown },
  fix: { label: "Исправление", color: "var(--accent)", Icon: ShieldCheck },
  neutral: { label: "Изменение", color: "var(--muted2)", Icon: FileText },
};
function countFor(journal: Journal, category: JournalCategory) {
  return journal.groups[category].reduce((n, group) => n + group.changes.length, 0);
}
export function PatchBreakdown({ journal }: { journal: Journal }) {
  if (!journal.count) return null;
  const active = sections.filter(s => countFor(journal, s.id));
  return <section className="space-y-7" aria-label="Наглядный разбор патча">
    <div className="grid gap-3 sm:grid-cols-3">
      {active.map(({id,name,Icon}) => <a key={id} href={"#" + id} className="card-dl flex items-center gap-3 p-4 hover:border-[var(--accent)]">
        <Icon className="h-6 w-6 shrink-0 text-[var(--accent)]" aria-hidden/>
        <span><strong className="block font-display text-2xl tabular-nums">{countFor(journal,id)}</strong><span className="text-sm text-[var(--muted2)]">{name}</span></span>
      </a>)}
    </div>
    <div className="card-dl border-[var(--accent)] p-5 md:p-6">
      <h2 className="font-display text-xl font-bold text-[var(--accent)]">Коротко о патче</h2>
      <p className="mt-1 text-xs text-[var(--muted2)]">Первые изменения из опубликованного списка Valve. Всего распознано: {journal.count}.</p>
      <ul className="mt-4 space-y-3">{journal.highlights.map((line,i)=><li className="flex items-start gap-3 text-sm leading-relaxed" key={i}><span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]"/>{line}</li>)}</ul>
    </div>
    <p className="text-xs leading-relaxed text-[var(--muted2)]">Разбор строится автоматически по тексту обновления. Цветные метки обозначают однозначные правки характеристик, а не прогноз винрейта. Смешанные и неясные правки отмечены нейтрально.</p>
    {active.map(({id,name,Icon}) => <section key={id} id={id} className="scroll-mt-24">
      <div className="mb-3 flex items-center gap-2"><Icon className="h-5 w-5 text-[var(--accent)]" aria-hidden/><h2 className="font-display text-xl font-bold">{name}</h2><span className="text-sm text-[var(--muted2)]">{countFor(journal,id)}</span></div>
      <div className="grid gap-3 lg:grid-cols-2">
        {journal.groups[id].map(group => <div key={group.label} className={"card-dl min-w-0 overflow-hidden " + (id === "general" ? "lg:col-span-2" : "")}>
          <div className="flex items-center gap-3 border-b border-[var(--line)] bg-[var(--panel)] p-4">
            {group.entity?.image ? <img src={group.entity.image} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded-lg object-contain"/> : <Icon className="h-6 w-6 shrink-0 text-[var(--muted2)]" aria-hidden/>}
            <div className="min-w-0 flex-1">
              {group.entity ? <Link prefetch={false} href={group.entity.href} className="font-display text-base font-bold break-words hover:text-[var(--accent)]">{group.label} ↗</Link> : <h3 className="font-display text-base font-bold break-words">{group.label}</h3>}
              <p className="text-xs text-[var(--muted2)]">Изменений: {group.changes.length}</p>
            </div>
          </div>
          <ul className="divide-y divide-[var(--line)]">{group.changes.map((change,i)=> {
            const {label,color,Icon:ToneIcon}=tones[change.tone];
            return <li key={i} className="flex gap-3 px-4 py-3"><ToneIcon className="mt-0.5 h-4 w-4 shrink-0" style={{color}} aria-hidden/><div className="min-w-0"><span className="block text-[10px] font-semibold uppercase tracking-wide" style={{color}}>{label}</span><p className="mt-1 text-sm leading-relaxed break-words">{change.text}</p></div></li>;
          })}</ul>
        </div>)}
      </div>
    </section>)}
    <a className="inline-flex items-center gap-2 text-sm text-[var(--accent)] hover:underline" href="#full-patch"><ChevronDown className="h-4 w-4"/>Полный текст обновления</a>
  </section>;
}
