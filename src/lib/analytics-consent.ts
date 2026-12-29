/** Explicit per-browser consent. No external analytics code is loaded without it. */
export const CONSENT_KEY = "dl_analytics_consent_v1";
export const COOKIE_SETTINGS_EVENT = "deadlock:cookie-settings";
export const PRIVACY_POLICY_EVENT = "deadlock:privacy-policy";
export type AnalyticsConsent = "accepted" | "declined";
export const METRIKA_ID = 114300683;
const TAG_ID = "deadlock-metrika-tag";
type Ym = ((...args: unknown[]) => void) & { a?: unknown[][]; l?: number };
type AnalyticsWindow = Window & { ym?: Ym; disableYaCounter114300683?: boolean };
let active = false;

export function parseConsent(value: string | null): AnalyticsConsent | null {
  return value === "accepted" || value === "declined" ? value : null;
}
export function readConsent(): AnalyticsConsent | null {
  try { return parseConsent(window.localStorage.getItem(CONSENT_KEY)); } catch { return null; }
}
export function rememberConsent(choice: AnalyticsConsent): void {
  try { window.localStorage.setItem(CONSENT_KEY, choice); } catch { /* the choice still applies on this page */ }
}

/** Fail closed and leave other local settings (roulette, quiz, sound) intact. */
function clearFirstPartyMetrika(): void {
  try {
    const names = document.cookie.split(";").map(part => part.trim().split("=")[0]).filter(name => /^_ym(?:_|\d)/.test(name));
    const domain = window.location.hostname;
    for (const name of names) {
      document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`;
      if (domain.includes(".")) document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}; SameSite=Lax`;
    }
    const storage = window.localStorage;
    for (let i = storage.length - 1; i >= 0; i--) {
      const key = storage.key(i);
      if (key && /^_ym(?:_|\d)/.test(key)) storage.removeItem(key);
    }
  } catch { /* some browsers block storage entirely */ }
}

export function applyConsent(choice: AnalyticsConsent | null): void {
  const w = window as AnalyticsWindow;
  if (choice !== "accepted") {
    w.disableYaCounter114300683 = true;
    if (choice === "declined") clearFirstPartyMetrika();
    if (active) {
      // Official Yandex API for stopping an initialized counter. Reload so no
      // third-party listeners or queued events remain in the page.
      try { w.ym?.(METRIKA_ID, "destruct"); } catch { /* reload still stops it */ }
      document.getElementById(TAG_ID)?.remove();
      active = false;
      window.location.reload();
    }
    return;
  }
  w.disableYaCounter114300683 = false;
  if (active) return;
  active = true;
  if (!w.ym) {
    const queue: Ym = (...args) => { (queue.a ??= []).push(args); };
    queue.l = Date.now();
    w.ym = queue;
  }
  w.ym(METRIKA_ID, "init", {
    ssr: true, webvisor: false, clickmap: false, referrer: document.referrer,
    url: window.location.href, accurateTrackBounce: true, trackLinks: true,
  });
  if (!document.getElementById(TAG_ID)) {
    const script = document.createElement("script");
    script.id = TAG_ID;
    script.async = true;
    script.src = `https://mc.yandex.ru/metrika/tag.js?id=${METRIKA_ID}`;
    document.head.appendChild(script);
  }
}
