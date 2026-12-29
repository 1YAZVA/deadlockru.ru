"use client";

import { useEffect, useState } from "react";
import { Cookie } from "lucide-react";
import { applyConsent, COOKIE_SETTINGS_EVENT, CONSENT_KEY, PRIVACY_POLICY_EVENT, readConsent, rememberConsent, type AnalyticsConsent } from "@/lib/analytics-consent";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [choice, setChoice] = useState<AnalyticsConsent | null>(null);

  useEffect(() => {
    const sync = () => {
      const saved = readConsent();
      setChoice(saved);
      setVisible(saved === null);
      applyConsent(saved);
    };
    sync();
    const settings = () => setVisible(true);
    const onStorage = (event: StorageEvent) => { if (event.key === CONSENT_KEY || event.key === null) sync(); };
    window.addEventListener(COOKIE_SETTINGS_EVENT, settings);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(COOKIE_SETTINGS_EVENT, settings);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  function choose(next: AnalyticsConsent) {
    rememberConsent(next);
    setChoice(next);
    setVisible(false);
    applyConsent(next);
  }
  if (!visible) return null;
  const button = "min-h-11 rounded-lg border border-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--accent)] hover:text-[#0D1110] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]";
  return (
    <aside aria-labelledby="cookie-consent-title" className="fixed inset-x-3 bottom-3 z-[70] mx-auto max-w-[920px] rounded-2xl border border-[var(--line)] bg-[var(--panel)] p-4 shadow-2xl sm:bottom-5 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
        <div className="min-w-0 flex-1">
          <h2 id="cookie-consent-title" className="flex items-center gap-2 text-base font-bold text-[var(--ink)]"><Cookie className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden /> Cookies и аналитика</h2>
          <p className="mt-1 text-sm leading-relaxed text-[var(--muted2)]">С твоего согласия Яндекс Метрика помогает нам узнавать, какие разделы полезнее. Основные функции сайта работают и без аналитики.</p>
          <button type="button" className="mt-1 text-xs text-[var(--accent)] underline underline-offset-2" onClick={() => window.dispatchEvent(new Event(PRIVACY_POLICY_EVENT))}>Политика конфиденциальности</button>
          {choice && <p className="mt-1 text-xs text-[var(--muted2)]">Текущий выбор: {choice === "accepted" ? "аналитика разрешена" : "аналитика отключена"}.</p>}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
          <button type="button" className={button} onClick={() => choose("declined")}>Отказаться</button>
          <button type="button" className={button} onClick={() => choose("accepted")}>Принять</button>
        </div>
      </div>
    </aside>
  );
}
