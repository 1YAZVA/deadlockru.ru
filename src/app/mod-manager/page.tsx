import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Download, FolderCheck, Gamepad2, ListOrdered, Search, ShieldCheck, SlidersHorizontal, Wrench } from "lucide-react";
import { Breadcrumbs, PageShell } from "@/components/pages/page-shell";
import { ModManagerDownloads } from "@/components/site/mod-manager-downloads";
import { DLMM_PAGE, DLMM_RELEASE, DLMM_SETUP } from "@/lib/mod-manager";

const title = "DeadlockRU Mod Manager — скачать менеджер модов Deadlock на русском";
const description = "Бесплатный Deadlock Mod Manager от DeadlockRU для Windows 10 и 11. Скачивайте моды с GameBanana в один клик, управляйте скинами, очередью загрузок и восстанавливайте папку addons. Инструкция на русском.";
const url = `https://deadlockru.ru${DLMM_PAGE}`;
const screenshots = {
  catalog: "/dlmm/manager-queue.webp",
  library: "/dlmm/manager-library.webp",
};
export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: DLMM_PAGE },
  openGraph: { title, description, url: DLMM_PAGE, type: "website", images: [{ url: screenshots.catalog, width: 1440, height: 1000, alt: "Интерфейс DeadlockRU Mod Manager" }] },
  twitter: { card: "summary_large_image", title, description, images: [screenshots.catalog] },
};
const software = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "DeadlockRU Mod Manager",
  alternateName: "Deadlock Mod Manager от DeadlockRU",
  description,
  url,
  applicationCategory: "GameApplication",
  operatingSystem: "Windows 10, Windows 11",
  inLanguage: "ru",
  downloadUrl: DLMM_SETUP,
  screenshot: [`https://deadlockru.ru${screenshots.catalog}`, `https://deadlockru.ru${screenshots.library}`],
  offers: { "@type": "Offer", price: "0", priceCurrency: "RUB" },
  author: { "@type": "Organization", name: "DeadlockRU", url: "https://deadlockru.ru/" },
};

const features = [
  { icon: Search, title: "Каталог модов на русском", text: "Скины героев, интерфейс, звуки, модели и другие категории GameBanana. Поиск, фильтр по герою и избранное." },
  { icon: ListOrdered, title: "Очередь загрузок", text: "Добавляйте несколько модов, следите за процентами, объёмом и скоростью, отменяйте и повторяйте загрузки." },
  { icon: SlidersHorizontal, title: "Мои моды", text: "Карточки с переключателями, включение и отключение без удаления, импорт и экспорт сборок." },
  { icon: Gamepad2, title: "Играть с модами или без", text: "Запуск через Steam. Для игры без модов файлы временно убираются и возвращаются после выхода." },
  { icon: FolderCheck, title: "Автопоиск Deadlock", text: "Менеджер ищет игру в библиотеках Steam и создаёт game/citadel/addons при необходимости." },
  { icon: Wrench, title: "Починить моды", text: "Восстанавливает подключение папки, проверяет VPK, предупреждает о конфликтах и неполных наборах." },
];
const steps = [
  ["Скачайте менеджер", "Выберите установщик Windows или распакуйте portable ZIP. Установка Python не требуется."],
  ["Найдите папку игры", "Менеджер определит путь к Deadlock в Steam. Если не получилось, откройте «Настройки» и выберите корень установки игры."],
  ["Выберите моды", "Откройте каталог, найдите нужный скин, звук или интерфейс. Нажмите «Установить» и при необходимости выберите вариант файла."],
  ["Запустите Deadlock", "Дождитесь окончания очереди и нажмите «Играть с модами». Для чистой игровой сессии используйте «Играть без модов»."],
];
const faqs = [
  ["Почему моды не работают после обновления Deadlock?", "Steam может заменить gameinfo.gi, а сама игра — изменить ресурсы. Закройте Deadlock и нажмите «Починить моды». Менеджер проверит папку addons и её подключение. Если мод несовместим с новым патчем, дождитесь обновления от автора."],
  ["Что делать, если сломалась камера?", "Сначала запустите игру без модов. Если проблема исчезнет, выключайте моды моделей и скинов, затем включайте их по одному. В разделе «Мои моды» есть подсказка и диагностика возможных конфликтов. Менеджер не может гарантировать исправление самой модели."],
  ["Куда устанавливаются моды?", "В папку <Deadlock>/game/citadel/addons. Менеджер создаёт её сам при необходимости; исходные ресурсы игры в папке citadel заменять вручную не нужно."],
  ["Можно ли обновить менеджер без удаления?", "Да. При наличии нового стабильного релиза приложение предлагает обновление. Закройте игру и дождитесь завершения загрузок. Настройки и установленные моды сохраняются отдельно от файлов приложения."],
  ["Что значит «Устаревший мод»?", "Метка отражает данные GameBanana, а предупреждение о давнем обновлении означает, что мод не обновлялся более 30 дней. Свежая дата снимает предупреждение при обновлении каталога, но не гарантирует совместимость."],
  ["Почему каталог или скачивание не открывается?", "Приложение получает файлы от GameBanana. Если источник недоступен, проверьте соединение и повторите загрузку. В настройках можно проверить подключение к API."],
  ["Это официальный менеджер Valve?", "Нет. DeadlockRU Mod Manager — независимое бесплатное приложение с открытым исходным кодом, не связанное с Valve. Правила игры могут меняться; проверяйте актуальные правила и используйте моды, не дающие игрового преимущества."],
];

export default function ModManagerPage() {
  return <PageShell>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(software).replace(/</g, "\\u003c") }} />
    <div className="container-dl py-7 sm:py-10">
      <Breadcrumbs items={[{ href: "/", label: "Главная" }, { href: "/mods/", label: "Моды" }, { label: "Mod Manager" }]} />
      <section className="card-dl relative overflow-hidden border-[var(--accent)]/30 p-5 sm:p-8 lg:p-10">
        <div aria-hidden className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-[var(--accent)] opacity-[0.09] blur-3xl" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div className="min-w-0">
            <div className="mb-5 flex items-center gap-3">
              <img src="/dlmm/logo.png" alt="" width={64} height={64} className="h-16 w-16 shrink-0 rounded-2xl border border-[var(--line)] bg-[#0d1110] object-contain p-1" />
              <div><p className="text-xs font-bold uppercase tracking-[0.17em] text-[var(--accent)]">Приложение Deadlock//RU</p><p className="mt-1 text-xs text-[var(--muted2)]">Бесплатно · открытый код MIT</p></div>
            </div>
            <h1 className="font-display text-[clamp(1.7rem,3.8vw,3rem)] font-bold leading-[1.14] tracking-tight">DeadlockRU<br className="hidden sm:block" /> Mod Manager</h1>
            <p className="mt-3 font-semibold text-[var(--accent)] sm:text-lg">Менеджер модов Deadlock на русском языке</p>
            <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--muted2)] sm:text-base">Устанавливайте моды из GameBanana, управляйте скинами, звуками и интерфейсом без ручной возни с VPK. Наше отдельное приложение для Windows 10 и 11.</p>
            <div className="mt-6"><ModManagerDownloads /></div>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted2)]">
              <span className="inline-flex items-center gap-1"><CheckCircle2 size={15} className="text-[var(--ok)]" /> Windows x64</span>
              <span className="inline-flex items-center gap-1"><CheckCircle2 size={15} className="text-[var(--ok)]" /> Без отдельной установки Python</span>
              <a href={DLMM_RELEASE} className="text-[var(--accent)] underline decoration-[var(--line)] underline-offset-4">Последний релиз ↗</a>
            </div>
          </div>
          <figure className="min-w-0 rounded-xl border border-[var(--line)] bg-[#0d1110] p-1.5 shadow-2xl">
            <a href={screenshots.catalog} target="_blank" rel="noopener noreferrer" aria-label="Открыть скриншот каталога и загрузок">
              <img src={screenshots.catalog} alt="DeadlockRU Mod Manager: каталог, фильтры по героям и очередь скачивания модов" width={1440} height={1000} className="block h-auto w-full rounded-lg" fetchPriority="high" />
            </a>
            <figcaption className="px-2 py-2 text-[11px] leading-relaxed text-[var(--muted2)]">Реальный интерфейс версии 1.3.1 · демонстрационная очередь и превью авторов из GameBanana.</figcaption>
          </figure>
        </div>
      </section>

      <section className="mt-12">
        <h2 className="font-display text-xl font-bold sm:text-2xl">Что умеет менеджер модов</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({icon: Icon,title,text}) => <article key={title} className="card-dl p-5">
            <Icon size={23} className="text-[var(--accent)]" aria-hidden />
            <h3 className="mt-3 font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted2)]">{text}</p>
          </article>)}
        </div>
      </section>
      <section className="mt-12 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-center">
        <figure className="card-dl overflow-hidden p-2">
          <a href={screenshots.library} target="_blank" rel="noopener noreferrer" aria-label="Открыть скриншот библиотеки модов"><img src={screenshots.library} alt="Установленные моды DeadlockRU с карточками, переключателями и кнопкой ремонта" width={1440} height={570} loading="lazy" decoding="async" className="h-auto w-full rounded-lg" /></a>
          <figcaption className="px-2 pb-1 pt-2 text-xs text-[var(--muted2)]">«Мои моды»: демонстрация включённых и выключенных файлов, не подтверждение совместимости показанных модов.</figcaption>
        </figure>
        <div className="min-w-0">
          <h2 className="font-display text-xl font-bold sm:text-2xl">Управляйте модами без удаления</h2>
          <p className="mt-3 text-sm leading-7 text-[var(--muted2)]">Включайте и выключайте моды переключателем. Делитесь сборкой с друзьями, проверяйте конфликты файлов и возвращайтесь к чистой версии игры. Устаревшие моды отмечаются предупреждениями, а не гарантированными знаками совместимости.</p>
          <Link href="/mods/" className="mt-4 inline-flex items-center gap-2 font-semibold text-[var(--accent)] hover:underline">Открыть каталог модов Deadlock <ArrowRight size={17} aria-hidden /></Link>
        </div>
      </section>
      <section className="mt-12" id="install">
        <h2 className="font-display text-xl font-bold sm:text-2xl">Как установить моды на Deadlock</h2>
        <ol className="mt-5 grid gap-3 sm:grid-cols-2">
          {steps.map(([heading,text],i) => <li key={heading} className="card-dl flex gap-4 p-5"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-[var(--accent)] bg-[var(--panel2)] font-display text-sm text-[var(--accent)]">{i+1}</span><div><h3 className="font-semibold">{heading}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--muted2)]">{text}</p></div></li>)}
        </ol>
      </section>

      <section className="mt-12" id="faq">
        <div className="flex items-center gap-2"><ShieldCheck size={23} className="text-[var(--accent)]" aria-hidden /><h2 className="font-display text-xl font-bold sm:text-2xl">Частые вопросы и решение проблем</h2></div>
        <div className="mt-5 space-y-3">
          {faqs.map(([question,answer]) => <details key={question} className="card-dl group p-4 sm:px-5">
            <summary className="cursor-pointer font-semibold leading-relaxed">{question}</summary><p className="mt-3 text-sm leading-7 text-[var(--muted2)]">{answer}</p>
          </details>)}
        </div>
      </section>
      <section className="card-dl mt-12 flex flex-col gap-5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div><h2 className="font-display text-lg font-bold">Готов установить моды?</h2><p className="mt-1 text-sm text-[var(--muted2)]">Последний выпуск DeadlockRU Mod Manager доступен бесплатно.</p></div>
        <a href={DLMM_SETUP} className="inline-flex w-fit items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-3 text-sm font-bold text-[#0d1110] hover:brightness-110"><Download size={18} aria-hidden /> Скачать менеджер</a>
      </section>
    </div>
  </PageShell>;
}
