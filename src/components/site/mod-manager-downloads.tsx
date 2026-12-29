"use client";
import { Download, Github, PackageOpen } from "lucide-react";
import { readConsent, METRIKA_ID } from "@/lib/analytics-consent";
import { DLMM_REPO, DLMM_SETUP, DLMM_PORTABLE } from "@/lib/mod-manager";

export function ModManagerDownloads() {
  const track = (where: string) => {
    if (readConsent() !== "accepted") return;
    try {
      const w = window as Window & { ym?: (...args: unknown[]) => void };
      w.ym?.(METRIKA_ID, "reachGoal", "dlmm_download", { where, page: "mod-manager" });
    } catch { /* downloading must always remain available */ }
  };
  return <div className="flex flex-wrap gap-2.5">
    <a href={DLMM_SETUP} onClick={() => track("setup")} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[#0d1110] transition hover:brightness-110">
      <Download size={19} aria-hidden /> Скачать для Windows
    </a>
    <a href={DLMM_PORTABLE} onClick={() => track("portable")} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--line)] bg-[var(--panel)] px-4 py-3 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--accent)]">
      <PackageOpen size={18} aria-hidden /> Portable ZIP
    </a>
    <a href={DLMM_REPO} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--line)] px-4 py-3 text-sm text-[var(--muted2)] transition hover:border-[var(--accent)] hover:text-[var(--ink)]">
      <Github size={18} aria-hidden /> Исходный код
    </a>
  </div>;
}
