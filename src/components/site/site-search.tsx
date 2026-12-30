"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Box, CalendarDays, Search, UserRound, X } from "lucide-react";
import { findSiteSearch, parseSearchIndex, SEARCH_KIND_LABELS, type SearchEntry, type SearchFilter } from "@/lib/site-search";

// Only download the compact index when someone opens search. Share a successful
// request across header instances; a failure is retryable, never cached forever.
let indexRequest: Promise<SearchEntry[]> | null = null;
function loadSearchIndex() {
  if (indexRequest) return indexRequest;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12000);
  return indexRequest = fetch("/api/site-search.json", { signal: controller.signal }).then(async response => {
    if (!response.ok) throw new Error("Search index unavailable");
    return parseSearchIndex(await response.json()).entries;
  }).catch(error => { indexRequest = null; throw error; }).finally(() => window.clearTimeout(timeout));
}

const FILTERS: { key: SearchFilter; label: string }[] = [
  { key: "all", label: "Всё" }, { key: "hero", label: "Герои" },
  { key: "item", label: "Предметы" }, { key: "patch", label: "Патчи" },
];
const SECTIONS = [
  { href: "/heroes/", label: "Все герои", Icon: UserRound },
  { href: "/items/", label: "Все предметы", Icon: Box },
  { href: "/patches/", label: "Журнал патчей", Icon: CalendarDays },
];
const ICONS = { hero: UserRound, item: Box, patch: CalendarDays } as const;

export function SiteSearch() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const resultsId = useId();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<SearchFilter>("all");
  const [selected, setSelected] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const list = useMemo(() => entries ? findSiteSearch(entries, query, filter) : [], [entries, query, filter]);
  const selectedIndex = Math.min(selected, Math.max(0, list.length - 1));
  const selectedId = list.length ? `${resultsId}-${selectedIndex}` : undefined;

  function openSearch() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    setQuery(""); setFilter("all"); setSelected(0); setOpen(true);
    // Native modal supplies Escape, focus trapping, and top-layer positioning
    // (important because the sticky site header applies backdrop filters).
    dialog.showModal();
    inputRef.current?.focus();
  }
  function closeSearch() { dialogRef.current?.close(); }

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.altKey && !event.shiftKey) {
        event.preventDefault();
        if (dialogRef.current?.open) inputRef.current?.focus();
        else openSearch();
      }
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!open || entries) return;
    let mounted = true;
    setError(false);
    loadSearchIndex().then(data => {
      if (mounted) setEntries(data);
    }).catch(() => {
      if (mounted) setError(true);
    });
    return () => { mounted = false; };
  }, [open, attempt, entries]);

  function onInputKey(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing || !list.length) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (selectedIndex + (event.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
      setSelected(next);
      document.getElementById(`${resultsId}-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      window.location.assign(list[selectedIndex].href);
    }
  }

  return (
    <>
      <button
        type="button" ref={triggerRef} aria-label="Поиск по сайту" aria-haspopup="dialog"
        onClick={openSearch}
        title="Поиск (Ctrl+K)"
        className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-full border border-[var(--line)] bg-[var(--panel)] px-2.5 text-sm text-[var(--ink)] transition-colors hover:border-[var(--accent)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] sm:px-3"
      >
        <Search className="h-4 w-4" aria-hidden />
        <span className="hidden lg:inline">Поиск</span>
        <kbd className="hidden rounded border border-[var(--line)] px-1 text-[10px] text-[var(--muted2)] xl:inline">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialogRef} aria-labelledby={headingId}
        onClose={() => { setOpen(false); triggerRef.current?.focus(); }}
        onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); closeSearch(); }
        }}
        onClick={event => { if (event.target === event.currentTarget) closeSearch(); }}
        className="fixed inset-x-0 top-0 bottom-auto z-[100] mx-auto mt-3 max-h-[calc(100dvh_-_1.5rem)] w-[calc(100%_-_1rem)] max-w-xl overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--panel2)] p-0 text-[var(--ink)] shadow-2xl backdrop:bg-black/70 sm:mt-[9vh] sm:max-h-[82dvh] sm:w-full"
      >
        <div className="flex max-h-[inherit] flex-col overflow-hidden">
          <div className="border-b border-[var(--line)] p-3 sm:p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 id={headingId} className="font-display text-base font-semibold">Поиск по DeadlockRU</h2>
              <button type="button" onClick={closeSearch} aria-label="Закрыть поиск" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--muted2)] hover:bg-[var(--panel)] hover:text-[var(--ink)]"><X className="h-5 w-5" aria-hidden /></button>
            </div>
            <div className="relative flex items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-3 focus-within:border-[var(--accent)]">
              <Search className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden />
              <input
                ref={inputRef} type="search" value={query} autoComplete="off" maxLength={100}
                onChange={event => { setQuery(event.target.value); setSelected(0); }}
                onKeyDown={onInputKey}
                role="combobox" aria-label="Имя героя, предмета или название патча" aria-autocomplete="list"
                aria-expanded={list.length > 0} aria-controls={resultsId} aria-activedescendant={selectedId}
                placeholder="Герой, предмет или патч…"
                className="h-12 min-w-0 flex-1 bg-transparent text-base text-[var(--ink)] outline-none placeholder:text-[var(--muted2)]"
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Категория результатов">
              {FILTERS.map(entry => (
                <button key={entry.key} type="button" aria-pressed={filter === entry.key}
                  onClick={() => { setFilter(entry.key); setSelected(0); inputRef.current?.focus(); }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${filter === entry.key ? "border-[var(--accent)] bg-[var(--accent-hover)] text-[var(--accent)]" : "border-[var(--line)] text-[var(--muted2)] hover:text-[var(--ink)]"}`}>
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3">
            {error ? (
              <div role="status" className="p-4 text-sm text-[var(--muted2)]">
                <p>Не удалось загрузить поиск.</p>
                <button type="button" onClick={() => setAttempt(n => n + 1)} className="mt-2 rounded-lg border border-[var(--accent)] px-3 py-2 text-[var(--accent)] hover:bg-[var(--accent-hover)]">Повторить загрузку</button>
                <p className="mt-3">Можно перейти в любой раздел ниже.</p>
              </div>
            ) : !entries ? (
              <div role="status" className="flex items-center gap-2 p-4 text-sm text-[var(--muted2)]"><span className="h-4 w-4 animate-spin rounded-full border-2 border-[var(--accent)] border-r-transparent" aria-hidden />Загружаем поиск…</div>
            ) : !query.trim() ? (
              <p className="p-4 text-sm text-[var(--muted2)]" role="status">Начните вводить название на русском или английском, либо дату обновления.</p>
            ) : !list.length ? (
              <p className="p-4 text-sm text-[var(--muted2)]" role="status">Ничего не найдено. Проверьте написание или смените категорию.</p>
            ) : (
              <p className="sr-only" role="status">Найдено результатов: {list.length}{list.length === 12 ? " (первые 12)" : ""}.</p>
            )}
            <ul id={resultsId} role="listbox" aria-label="Результаты поиска" className="space-y-1">
              {list.map((entry, index) => {
                const Icon = ICONS[entry.kind];
                return (
                  <li key={entry.href} role="presentation">
                    <a
                      href={entry.href} id={`${resultsId}-${index}`} role="option" aria-selected={selectedIndex === index} tabIndex={-1}
                      onMouseEnter={() => setSelected(index)}
                      className={`flex min-h-[58px] items-center gap-3 rounded-xl border px-2.5 py-2 transition-colors ${selectedIndex === index ? "border-[var(--line)] bg-[var(--accent-hover)]" : "border-transparent hover:bg-[var(--panel)]"}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--panel)] text-[var(--accent)]">
                        {entry.image ? <img src={entry.image} alt="" width={40} height={40} className="h-full w-full object-contain" /> : <Icon className="h-5 w-5" aria-hidden />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block break-words text-sm font-semibold text-[var(--ink)]">{entry.title}</span>
                        {(entry.alternate || entry.detail) && <span className="block break-words text-xs text-[var(--muted2)]">{[entry.alternate, entry.detail].filter(Boolean).join(" · ")}</span>}
                      </span>
                      <span className="hidden shrink-0 text-[11px] text-[var(--muted2)] sm:inline">{SEARCH_KIND_LABELS[entry.kind]}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden />
                    </a>
                  </li>
                );
              })}
            </ul>
            {!list.length && (
              <div className="grid gap-1 p-2 sm:grid-cols-3">
                {SECTIONS.map(({ href, label, Icon }) => <a key={href} href={href} className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--line)] px-2.5 py-2 text-xs text-[var(--ink)] hover:border-[var(--accent)]"><Icon className="h-4 w-4 text-[var(--accent)]" aria-hidden />{label}</a>)}
              </div>
            )}
          </div>
          <p className="hidden border-t border-[var(--line)] px-4 py-2 text-[11px] text-[var(--muted2)] sm:block">↑ ↓ — выбрать · Enter — открыть · Esc — закрыть</p>
        </div>
      </dialog>
    </>
  );
}
