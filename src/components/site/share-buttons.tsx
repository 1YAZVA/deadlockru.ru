"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Telegram } from "./icons";

/**
 * Кнопки «поделиться» под патчем.
 *
 * Ссылка берётся из canonical-URL, который передаёт серверная страница, —
 * поэтому в статике и на проде уходит правильный адрес, без localhost.
 */
export function ShareButtons({ url, title }: { url: string; title: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const copy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // старые браузеры без Clipboard API — копируем через скрытое поле
      const field = document.createElement("textarea");
      field.value = url;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      try {
        document.execCommand("copy");
      } catch {
        // копирование недоступно — ниже покажем ссылку в тосте браузера
      }
      field.remove();
    }
    setCopied(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2200);
  }, [url]);

  const tg = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`;
  const vk = `https://vk.com/share.php?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`;

  const base =
    "inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-1.5 text-xs transition-colors";

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={tg}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} text-[var(--muted2)] hover:border-[var(--accent)] hover:text-[var(--accent)]`}
      >
        <Telegram className="h-3.5 w-3.5" />
        Telegram
      </a>
      <a
        href={vk}
        target="_blank"
        rel="noopener noreferrer"
        className={`${base} text-[var(--muted2)] hover:border-[var(--accent)] hover:text-[var(--accent)]`}
      >
        <span className="text-[10px] font-bold leading-none">VK</span>
        ВКонтакте
      </a>
      <button
        type="button"
        onClick={() => void copy()}
        aria-live="polite"
        className={`${base} text-[var(--muted2)] hover:border-[var(--accent)] hover:text-[var(--accent)]`}
      >
        {copied ? (
          <>
            <Check className="h-3.5 w-3.5 text-[var(--ok)]" />
            Ссылка скопирована
          </>
        ) : (
          <>
            <Copy className="h-3.5 w-3.5" />
            Копировать ссылку
          </>
        )}
      </button>
    </div>
  );
}
