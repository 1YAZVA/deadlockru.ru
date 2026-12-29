"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, ShieldHalf, Swords, X } from "lucide-react";
import type { HeroExtraData, HeroRow, ItemRow } from "@/lib/site";
import { apiGet, fmtInt, wrColor } from "@/lib/site";
import { MIN_COUNTER_MATCHES, parseCounterRecord, rankCounterpicks, type CounterRating, type CounterRecord } from "@/lib/counterpicks";
import { EmptyState, HeroIcon, ItemIcon, Spinner } from "./shared";

type HeroData = { extra?: (Omit<HeroExtraData, "counters"> & { counters?: unknown }) | null };
type Threat = "healing" | "bullet" | "spirit" | "control";
const THREATS: { id: Threat; title: string; reason: string }[] = [
  { id: "healing", title: "Сильное лечение", reason: "Снижение получаемого противником лечения" },
  { id: "bullet", title: "Урон от оружия", reason: "Положительное сопротивление пулям" },
  { id: "spirit", title: "Спиритический урон", reason: "Положительное сопротивление спиритизму" },
  { id: "control", title: "Контроль и дебаффы", reason: "Сокращение длительности отрицательных эффектов или снятие дебаффов" },
];

function itemFitsThreat(item: ItemRow, threat: Threat) {
  const props = Array.isArray(item.props) ? item.props : [];
  const value = (p: { value: string }) => Number(String(p.value).replace(",", ".").replace(/[^0-9+.-]/g, ""));
  const text = (item.descriptionEn || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  switch (threat) {
    case "healing": return props.some(p => /получаемое лечение/i.test(p.label) && value(p) < 0) &&
      /(?:reduc\w*|decreas\w*)[^.!?]{0,100}(?:healing|heal)/i.test(text);
    case "bullet": return props.some(p => p.cssClass === "bullet_armor_up" && value(p) > 0 && /сопр/i.test(p.label));
    case "spirit": return props.some(p => p.cssClass === "tech_armor_up" && value(p) > 0 && /сопр/i.test(p.label));
    case "control": return /(?:reduces the duration of all negative effects|remove all non-stun debuffs|remove all debuffs|remove debuffs)/i.test(text);
  }
}
const pct = (n: number | null) => n === null ? "—" : n.toFixed(1) + "%";
const heroName = (h?: HeroRow) => h?.nameRu || h?.name || "—";
const MAX_ENEMIES = 6;

export function ToolCounterpicks({ heroes, items, onOpenHero }: {
  heroes: HeroRow[]; items: ItemRow[]; onOpenHero?: (id: number) => void;
}) {
  const [picked, setPicked] = useState<number[]>([]);
  const [query, setQuery] = useState("");
  const [records, setRecords] = useState<Map<number, CounterRecord>>(new Map());
  const [failures, setFailures] = useState<number[]>([]);
  const [pending, setPending] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sort, setSort] = useState<"average" | "worst">("average");
  const [showAll, setShowAll] = useState(false);
  const [itemHero, setItemHero] = useState<number | null>(null);
  const [itemData, setItemData] = useState<{ id: number; data: HeroData | null } | null>(null);
  const [threats, setThreats] = useState<Threat[]>([]);
  const cache = useRef(new Map<number, Promise<HeroData>>());

  function getDetail(id: number) {
    let promise = cache.current.get(id);
    if (!promise) {
      promise = apiGet<HeroData>("/api/hero/" + id).catch(error => {
        cache.current.delete(id);
        throw error;
      });
      cache.current.set(id, promise);
    }
    return promise;
  }

  useEffect(() => {
    let alive = true;
    setRecords(new Map());
    setFailures([]);
    if (!picked.length) { setPending(false); return; }
    setPending(true);
    Promise.all(picked.map(async id => {
      try { return { id, record: parseCounterRecord((await getDetail(id)).extra?.counters) }; }
      catch { return { id, record: null }; }
    })).then(results => {
      if (!alive) return;
      const next = new Map<number, CounterRecord>(), missing: number[] = [];
      for (const row of results) {
        if (row.record) next.set(row.id, row.record);
        else missing.push(row.id);
      }
      setRecords(next); setFailures(missing); setPending(false);
    });
    return () => { alive = false; };
  }, [picked, retry]);

  useEffect(() => {
    if (itemHero === null || picked.includes(itemHero)) return;
    let alive = true;
    setItemData(null);
    getDetail(itemHero)
      .then(data => { if (alive) setItemData({ id: itemHero, data }); })
      .catch(() => { if (alive) setItemData({ id: itemHero, data: null }); });
    return () => { alive = false; };
  }, [itemHero, picked, retry]);

  const heroById = useMemo(() => new Map(heroes.map(h => [h.id, h])), [heroes]);
  const itemById = useMemo(() => new Map(items.map(item => [item.id, item])), [items]);
  const candidates = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("ru");
    return heroes.filter(h => !q || (h.name + " " + (h.nameRu || "")).toLocaleLowerCase("ru").includes(q))
      .sort((a, b) => heroName(a).localeCompare(heroName(b), "ru"));
  }, [heroes, query]);
  const ratings = useMemo(() => rankCounterpicks(heroes.map(h => h.id), picked, records, sort), [heroes, picked, records, sort]);
  const complete = ratings.filter(r => r.complete);
  const partial = ratings.filter(r => !r.complete && r.coverage > 0);
  const missing = ratings.length - complete.length - partial.length;
  const limited = [...records.values()].some(r => !r.completeSnapshot);
  const modes = new Set([...records.values()].map(r => r.mode));
  const syncedDates = [...records.values()].map(r => r.syncedAt).filter((d): d is string => !!d).sort();
  const oldest = syncedDates[0];
  const relevantItems = itemData?.id === itemHero && Array.isArray(itemData?.data?.extra?.topItems)
    ? itemData!.data!.extra!.topItems
      .filter(p => Number.isFinite(p.matches) && p.matches >= MIN_COUNTER_MATCHES && Number.isFinite(p.winRate) && p.winRate >= 0 && p.winRate <= 100 && itemById.has(p.itemId))
      .sort((a, b) => b.matches - a.matches).slice(0, 6)
    : [];
  const utilityItems = useMemo(() => threats.map(threat => ({
    ...THREATS.find(t => t.id === threat)!,
    items: items.filter(item => item.type === "upgrade" && !item.name.startsWith("upgrade_") && (item.stat?.matches ?? 0) >= MIN_COUNTER_MATCHES && itemFitsThreat(item, threat))
      .sort((a, b) => a.cost - b.cost || (b.stat?.matches ?? 0) - (a.stat?.matches ?? 0)).slice(0, 4),
  })), [items, threats]);

  useEffect(() => {
    if (itemHero !== null) document.getElementById("counter-item-panel")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [itemHero]);

  function toggleEnemy(id: number) {
    setPicked(old => old.includes(id) ? old.filter(x => x !== id) : old.length < MAX_ENEMIES ? [...old, id] : old);
    setShowAll(false); setItemHero(null); setPending(true);
  }

  function resultRow(r: CounterRating, rank?: number) {
    const hero = heroById.get(r.heroId);
    if (!hero) return null;
    return (
      <div key={r.heroId} className="rounded-lg border border-[var(--line)] bg-[var(--panel2)] p-3" data-counter-hero={r.heroId}>
        <div className="flex flex-wrap items-center gap-3">
          {rank !== undefined ? <span className="w-6 text-center font-display text-sm text-[var(--accent)]">#{rank}</span> : null}
          <HeroIcon hero={hero} size={44} rounded={7} />
          <div className="min-w-[7rem] flex-1">
            <div className="font-bold">{heroName(hero)}</div>
            <div className="text-xs text-[var(--muted2)]">Матчапы: {r.coverage}/{picked.length}{r.mixedMode ? " · разные типы статистики" : ""}</div>
          </div>
          <div className="text-right">
            <div className="text-xl font-bold" style={{ color: r.mean === null ? "var(--muted2)" : wrColor(r.mean) }}>{pct(r.mean)}</div>
            <div className="text-[11px] text-[var(--muted2)]">{r.complete ? "средний WR" : r.mixedMode ? "несопоставимые данные" : "только известные пары"}</div>
          </div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <button type="button" className="rounded-md border border-[var(--line)] px-3 py-1.5 text-xs hover:border-[var(--accent)]" onClick={() => setItemHero(hero.id)} aria-pressed={itemHero === hero.id}>Предметы</button>
            {onOpenHero ? <button type="button" className="rounded-md border border-[var(--line)] px-3 py-1.5 text-xs hover:border-[var(--accent)]" onClick={() => onOpenHero(hero.id)}>О герое</button> : null}
          </div>
        </div>
        {r.worst !== null ? <div className="mt-2 text-xs text-[var(--muted2)]">Самый сложный известный матчап: <b style={{color: wrColor(r.worst)}}>{pct(r.worst)}</b></div> : null}
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {picked.map(enemyId => {
            const pair = r.pairs.find(p => p.opponentId === enemyId);
            const enemy = heroById.get(enemyId);
            return <div key={enemyId} className="flex items-center gap-2 rounded-md border border-[var(--line)] px-2 py-1.5">
              <HeroIcon hero={enemy} size={26} rounded={4} />
              <div className="min-w-0 flex-1 text-xs"><div className="truncate">{heroName(enemy)}</div>
                <div className="text-[10px] text-[var(--muted2)]">{pair ? fmtInt(pair.matches) + " матчей" : "нет данных"}</div></div>
              <b className="text-xs" style={{color: pair ? wrColor(pair.winRate) : "var(--muted2)"}}>{pair ? pct(pair.winRate) : "—"}</b>
            </div>;
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="card-dl p-4 md:p-5">
        <div className="mb-1 flex items-center gap-2"><Swords className="h-5 w-5 text-[var(--accent)]" /><h3 className="font-display text-lg font-bold">Подбор контрпиков</h3></div>
        <p className="text-sm text-[var(--muted2)]">Выберите до шести вражеских героев. Подбор основан на результатах реальных матчей против каждого из них, а не только на общем винрейте героя.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {picked.map(id => <button key={id} type="button" className="flex items-center gap-2 rounded-full border border-[var(--accent)] bg-[var(--panel2)] px-2 py-1 text-xs" onClick={() => toggleEnemy(id)}><HeroIcon hero={heroById.get(id)} size={24} rounded={5} />{heroName(heroById.get(id))}<X className="h-3 w-3" /></button>)}
          <span className="text-xs text-[var(--muted2)]">{picked.length}/{MAX_ENEMIES}</span>
          {picked.length ? <button type="button" className="text-xs underline text-[var(--muted2)]" onClick={() => {setPicked([]); setItemHero(null);}}>Сбросить</button> : null}
        </div>
        <label className="mt-4 flex items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-2 text-sm"><Search className="h-4 w-4 text-[var(--muted2)]" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Найти вражеского героя" className="w-full bg-transparent outline-none" /></label>
        <div className="mt-3 grid max-h-80 grid-cols-2 gap-2 overflow-auto sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {candidates.map(hero => {
            const active = picked.includes(hero.id);
            return <button key={hero.id} type="button" aria-pressed={active} disabled={!active && picked.length >= MAX_ENEMIES} onClick={() => toggleEnemy(hero.id)} className={"flex min-w-0 items-center gap-2 rounded-lg border p-2 text-left text-xs transition-colors disabled:opacity-40 " + (active ? "border-[var(--accent)] bg-[var(--panel2)]" : "border-[var(--line)] hover:border-[var(--accent)]")}>
              <HeroIcon hero={hero} size={32} rounded={5} /><span className="truncate">{heroName(hero)}</span>
            </button>;
          })}
        </div>
        {!candidates.length ? <p className="mt-3 text-xs text-[var(--muted2)]">Герои не найдены.</p> : null}
      </section>
      {!picked.length ? <EmptyState title="Выберите противников" hint="Результаты и статистика появятся здесь." /> : pending ? <Spinner label="Проверяем статистику выбранных героев…" /> : (
        <>
          <section aria-label="Результаты контрпиков" className="card-dl p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div><h3 className="font-display text-lg font-bold">Рекомендации</h3><div className="text-xs text-[var(--muted2)]">{complete.length} с полной выборкой · {partial.length} с неполной · {missing} без данных</div></div>
              <label className="text-xs text-[var(--muted2)]">Сортировка <select value={sort} onChange={e => setSort(e.target.value as "average" | "worst")} className="ml-2 rounded-md border border-[var(--line)] bg-[var(--panel2)] p-1.5 text-[var(--ink)]"><option value="average">Средний винрейт</option><option value="worst">Лучший худший матчап</option></select></label>
            </div>
            <div className="mt-3 text-xs leading-relaxed text-[var(--muted2)]">
              Источник: <a className="underline" href="https://api.deadlock-api.com/docs" target="_blank" rel="noopener noreferrer">Deadlock API</a> · обычные матчи, выборка за последние 30 дней · минимум {MIN_COUNTER_MATCHES} матчей на пару.
              {oldest ? " Старейший снимок: " + new Date(oldest).toLocaleString("ru-RU") + "." : ""}
              {" Среднее по отдельным противникам не равно вероятности победы над всей командой: матчи могут пересекаться."}
            </div>
            {modes.has("same-lane") ? <p className="mt-3 rounded-md border border-[var(--line)] p-2 text-xs text-[var(--muted2)]">Статистика по линии: винрейт матча, когда герои были назначены на одну линию. Это не прогноз против всего вражеского состава; статистика по всей команде пока недоступна. {modes.size > 1 ? "Разные типы статистики не усредняются." : ""}</p> : null}
            {limited ? <p className="mt-3 rounded-md border border-[var(--line)] p-2 text-xs text-[var(--muted2)]">В части старых снимков есть только самые трудные и лёгкие матчапы; неполные строки не считаются полноценным рейтингом.</p> : null}
            {!!failures.length ? <div className="mt-3 rounded-md border border-[var(--line)] p-2 text-xs text-[var(--muted2)]">Нет выборки: {failures.map(id => heroName(heroById.get(id))).join(", ")}. <button type="button" className="underline" onClick={() => { failures.forEach(id => cache.current.delete(id)); setPending(true); setRetry(x => x + 1); }}>Повторить</button></div> : null}
            <div className="mt-4 space-y-3">
              {complete.slice(0, showAll ? undefined : 8).map((r, i) => resultRow(r, i + 1))}
              {!complete.length ? <p className="text-sm text-[var(--muted2)]">Нет героя с сопоставимыми данными против каждого выбранного противника. Не будем выдавать неполную выборку за точный результат.</p> : null}
              {complete.length > 8 ? <button type="button" className="rounded-md border border-[var(--line)] px-3 py-2 text-xs" onClick={() => setShowAll(x => !x)}>{showAll ? "Показать 8" : "Показать всех (" + complete.length + ")"}</button> : null}
              {partial.length > 0 ? <details className="mt-3"><summary className="cursor-pointer text-sm font-bold">Неполные данные ({partial.length})</summary><div className="mt-3 space-y-3">{partial.map(r => resultRow(r))}</div></details> : null}
            </div>
          </section>
          {itemHero !== null && !picked.includes(itemHero) ? <section id="counter-item-panel" className="card-dl scroll-mt-20 p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-display text-lg font-bold">Предметы для {heroName(heroById.get(itemHero))}</h3><button type="button" className="text-xs text-[var(--muted2)] underline" onClick={() => setItemHero(null)}>Закрыть</button></div>
            <p className="mt-2 text-xs text-[var(--muted2)]">Популярные предметы этого героя по числу матчей. Это общая статистика покупок, не статистика против выбранного состава и не доказательство, что покупка повышает шанс победы.</p>
            {itemData?.id !== itemHero ? <Spinner label="Загрузка предметов…" /> : relevantItems.length ? <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{relevantItems.map(p => {
              const item = itemById.get(p.itemId)!;
              return <div key={p.itemId} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--panel2)] p-2"><ItemIcon item={item} size={38} rounded={5} /><div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold">{item.nameRu || item.name}</div><div className="text-[11px] text-[var(--muted2)]">{fmtInt(item.cost)} душ · {fmtInt(p.matches)} матчей</div></div><b style={{color: wrColor(p.winRate)}} className="text-xs">{pct(p.winRate)}</b></div>;
            })}</div> : <p className="mt-3 text-sm text-[var(--muted2)]">Нет подтверждённой выборки покупок для этого героя. {!itemData?.data ? <button type="button" className="underline" onClick={() => {cache.current.delete(itemHero);setRetry(v => v + 1);}}>Повторить</button> : null}</p>}
          </section> : null}
          <section className="card-dl p-4 md:p-5">
            <div className="flex items-center gap-2"><ShieldHalf className="h-5 w-5 text-[var(--accent)]" /><h3 className="font-display text-lg font-bold">Ситуативные предметы</h3></div>
            <p className="mt-2 text-xs text-[var(--muted2)]">Выберите угрозы, которые видите у противников. Подбор основан на описаниях предметов с подтверждёнными покупками; автоматически приписывать герою угрозу без данных не будем.</p>
            <div className="mt-3 flex flex-wrap gap-2">{THREATS.map(threat => <button type="button" key={threat.id} aria-pressed={threats.includes(threat.id)} onClick={() => setThreats(old => old.includes(threat.id) ? old.filter(x => x !== threat.id) : [...old, threat.id])} className={"rounded-full border px-3 py-1.5 text-xs " + (threats.includes(threat.id) ? "border-[var(--accent)]" : "border-[var(--line)]")}>{threat.title}</button>)}</div>
            {utilityItems.map(group => <div key={group.id} className="mt-4"><h4 className="text-sm font-bold">{group.title}</h4><p className="text-xs text-[var(--muted2)]">{group.reason}</p><div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{group.items.map(item => <div key={item.id} className="flex items-center gap-2 rounded-md border border-[var(--line)] p-2"><ItemIcon item={item} size={34} rounded={4} /><div className="min-w-0"><div className="truncate text-xs font-semibold">{item.nameRu || item.name}</div><div className="text-[10px] text-[var(--muted2)]">{fmtInt(item.cost)} душ</div></div></div>)}</div>{!group.items.length ? <div className="mt-2 text-xs text-[var(--muted2)]">В каталоге нет однозначно подтверждённых эффектов.</div> : null}</div>)}
          </section>
        </>
      )}
    </div>
  );
}
