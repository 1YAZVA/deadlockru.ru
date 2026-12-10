# HANDOFF — фан-сайт DeadlockRU (deadlockru.ru)

## Что это
Глобальный фан-портал Deadlock ( Valve, appid 1422450 ) в стиле тёмного игрового сайта с золотым акцентом.
Одностраничное приложение: 12 разделов на хеш-навигации `#home #news #heroes #meta #items #mods #leaderboard #esports #guides #tools #commands #account`.

## Стек
- **Next.js 16 (App Router) + React 19 + TypeScript 5** (dev-сервер на порту 3000)
- **Tailwind CSS 4** (через @tailwindcss/postcss), lucide-react (иконки), recharts (графики)
- **Prisma 6 + SQLite** — база уже наполнена синками: `db/custom.db` (путь в `.env`, DATABASE_URL=file:...)
- Пакетный менеджер — bun (`bun.lock`), но работает и npm: `npm install`
- Прод-сборка: standalone (`npm run build` → `bun .next/standalone/server.js`), в корне есть Caddyfile

## Запуск
```bash
npm install            # или bun install
npx prisma generate
npm run dev            # → http://localhost:3000
```
База готова к работе сразу — данные героев/предметов/патчей/лидербордов/киберспорта уже в db/custom.db.

## Структура
- `src/app/page.tsx` — хеш-навигация вкладок + History API (кнопка «Назад» работает: вкладки через pushState+hashchange, карточка героя через history.state.dlHero)
- `src/app/globals.css` — вся дизайн-система: золото `--accent:#C8A96A`, `--panel/--panel2/--line/--muted2/--ok/--danger`, классы `card-dl`, `container-dl`, `SectionHeader`, стили рулетки (`.rl-*`), квиза (`.qz-*`), рангов, новостей
- `src/components/site/` — секции вкладок + `roulette.tsx` (рулетка героев с рандом-билдом, вкладом, звуком, конфетти) + 6 инструментов (`tool-compare/builder/patch-impact/live/quiz/sync`) + `mods-section.tsx` (полный каталог модов GameBanana: категории, подфильтр по герою с русскими именами и иконками, витрина нашего Deadlock Mod Manager)
- `public/dlmm/logo.png` — логотип Deadlock Mod Manager (256×256, из `tools/logo_data.py` репозитория DLMM). Витрина в «Модах» ведёт на latest-релиз GitHub (`releases/latest/download/Setup_DLMM.exe` и портативный zip), версию на сайте обновлять не нужно; клики пишутся в Метрику целью `dlmm_download`
- `src/app/api/` — роуты: `heroes, hero/[id], items, meta, leaderboard, live, patches, esports, mods, player, search, state, sync, quiz, img` (img — прокси картинок с кэшем `.img-cache`)
- `src/lib/site.ts` — типы, форматтеры, `viaImgProxy`, `apiGet`, `sanitizeHtml`, RU-словари рангов
- `prisma/schema.prisma` — модели (Hero, Item, HeroStat, HeroExtra, Patch, Leaderboard, Esports...). Русская локализация способностей лежит в таблице Item (type="ability", поля nameRu/descriptionRu)
- `public/commands` — самохостные HQ-иконки легендарок (200×200), `public/fonts` — шрифты (все бесплатные, SIL OFL 1.1 — лицензия приложена: `public/fonts/FONTS-LICENSE.txt`)
- `scripts/verify-*.js` — Playwright-проверки фич (звук рулетки, назад, видеофон, квиз, юр-маркировка) — готовые примеры тестов

## Данные и синхронизация
- Источники: deadlock-api.com (герои, винрейты, лидерборды 5 регионов, активные матчи), Steam Web API (онлайн, RSS новостей и патчей), Liquipedia/collegedeadlock (киберспорт), GameBanana API v11 (весь каталог модов, игра id 20948: ~6,3 тыс. записей после фильтра NSFW/устаревших, ≈141 страница по 50; превью грузятся с CDN GameBanana, сами файлы модов сайт не хранит)
- Синк вручную: вкладка **Инструменты → Центр автоматизации** (кнопки «Запустить сейчас», журналы, расписания)
- Данные обновляются автоматически по расписанию синков (meta раз в 2 ч, лидерборд раз в 30 мин, новости раз в час) — механизм в `src/app/api/sync` и компоненте ToolSync

## Грабли (важно!)
1. **dev-сервер кэширует CSS** после правок globals.css — перезапускать: `pkill -f "next dev"; pkill -f "next-server"; (nohup ./node_modules/.bin/next dev -p 3000 > dev.log 2>&1 &)`
2. `npx tsc --noEmit` шумит СТАРЫМИ ошибками (BigInt-литералы в `src/lib/buildroll.ts`, `src/app/api/player/route.ts`) — это не ломает билд и не относится к новым правкам
3. `.img-cache/` — регенерируемый кэш прокси-картинок, можно удалять
4. `.env` — только локальный путь к SQLite, секретов нет
5. В HISTORY-паке git не включён в архив (41 МБ снапшотов БД); лог работы ниже

## Статическая версия для GitHub Pages (добавлено 16.11.2026)
Сайт собирается в двух режимах:
- **серверный** (по умолчанию): `npm run build` → standalone + API-роуты (VPS/локально);
- **статический** (GitHub Pages): `BUILD_STATIC=1 NEXT_PUBLIC_STATIC=1 NEXT_PUBLIC_API_BASE=<url функции> npx next build` после удаления `src/app/api` — см. `.github/workflows/deploy.yml`.
Ключевые файлы статической версии:
- `scripts/export-data.mjs` — генерирует `public/api/*.json` (те же фигуры ответов, что и роуты) и зеркалирует картинки в `public/img-mirror` (кэш `.img-mirror/`); либы базы не трогает, читает DATABASE_URL
- `scripts/run-sync.ts` — прогон синка в Actions (задачи те же: catalog/stats/counters/extras/leaderboard/patches/online/ranks/all)
- `.github/workflows/deploy.yml` — cron каждые 2 ч: синк → экспорт → сборка → Pages; кэш базы коммитится обратно ([skip ci])
- `src/lib/site.ts`: STATIC_MODE/REMOTE_API — маппинг /api/* → .json, «Аккаунт» и поиск игроков → функция Яндекса (NEXT_PUBLIC_API_BASE)
- `yandex-function/` (+ `yandex-function.zip`) — Node-функция Яндекса: точный порт /api/player и /api/search, CORS, кэш 10 мин; entrypoint `index.handler`, публичная
- **Живой онлайн** (исправлено 09.12.2026): `state.json` статический и застывал до следующего деплоя (а GitHub cron режет до ~3 запусков/сутки), поэтому счётчик врал. Теперь:
  - `src/lib/live-online.ts` — клиент раз в минуту тянет свежий снапшот и берёт самый новый из источников: ветка `live` (`raw.githubusercontent.com/1YAZVA/deadlockru.ru/live/data/live.json`, CORS `*`, но CDN держит копию до 5 мин) → если raw-копия старше 8 минут (сторож пишет раз в 5), тот же файл через GitHub Contents API (`Accept: application/vnd.github.raw`, кэш 60 с, лимит не тратится постоянно) → `main`; функция Яндекса `?path=/api/online` спрашивается только если данные старше 20 минут или GitHub недоступен, иначе её старая версия сыпала 404 в консоль; при отказе всех остаётся статический `state.json`;
  - `data/live.json` в ветке `live` обновляет локальный сторож `C:\Users\asita\deadlockru-bot\watch.mjs` каждые 5 минут (Task Scheduler `DeadlockruPatchWatch`), force-пушем одного коммита — история не пухнет; источник: `nConcurrentInGame` со страницы Steam Charts + `peak_in_game` из `ISteamChartsService`;
  - шапка и карточка «Онлайн Steam» показывают время снапшота (`timeAgo`), чтобы старое число не выглядело как «сейчас»;
  - `scripts/export-data.mjs` при сборке подхватывает `data/live.json`, если он свежее базы;
  - в функции Яндекса добавлен `GET ?path=/api/online` (`{live, peak, updated}`, кэш 60 с) — сработает после загрузки новой версии `yandex-function.zip` в консоли Яндекс.Облака;
  - `src/lib/site.ts`: `apiGet` теперь ходит в функцию как `?path=/api/player|/api/search` (старый вид `<base>/api/player` давал 400 `invalid functionID`).
- Клиентские отличия в статике: лидерборд и новости фильтруются на клиенте (полный файл региона/ленты), квиз берёт весь банк и выбирает 12 случайных, «Центр автоматизации» показывает информационную карточку вместо синка
- Полная инструкция владельца: `GITHUB-SETUP.md`

## Легальность (проверено 16.11.2026 — при переработке НЕ удалять)
- **Шрифты**: все бесплатные по SIL OFL 1.1 (Golos Text, Unbounded, Limelight). Полный текст лицензии и атрибуция — `public/fonts/FONTS-LICENSE.txt` (требование OFL при распространении файлов). Не заменять платными шрифтами.
- **Возрастная маркировка 18+** (бейдж в шапке у логотипа + строка с пояснением в футере) — обязательна по ФЗ-436 «О защите детей от информации» ст. 12 для всех сайтов в РФ с 01.03.2025. Категория выбрана консервативно: у Deadlock нет официального возрастного рейтинга в РФ, контент игры — насилие (аналог CS2=18+, Dota 2=16+). Завышение не наказывается, занижение — ст. 6.17 КоАП РФ.
- **Политика конфиденциальности** — модальное окно из футера (7 разделов, 152-ФЗ): сайт не собирает ПДн на сервере, localStorage только для настроек, данные игроков из открытых источников, внешние ссылки, почта обращений, правообладатели.
- **Дисклеймер**: «Сайт не аффилирован с Valve», Deadlock — торговая марка Valve Corporation — обязательно сохранять в футере.
- **Атрибуция источников данных** в футере: deadlock-api.com, Steam Web API, Steam RSS, Liquipedia (CC BY-SA), collegedeadlock.com, GameBanana — не удалять (требование лицензии CC BY-SA для киберспортивных данных). Файлы модов сайт не хранит: каталог и превью ведут на GameBanana, права принадлежат авторам модов.
- **Рекламы нет** — если добавится, потребуется маркировка и учёт в ЕРЗ (ОРД) по закону «О рекламе».

## Обратная связь проекта
Почта по всем вопросам: deadlockru.ru@gmail.com (футер: иконка-конверт, ссылка «Обратная связь», золотой адрес в дисклеймере).

## Лог работы (все коммиты, новые сверху)
- feat(commands): каталог команд вырос с 40 до 97 — добавлены проверенные по Deadlock Wiki (09.12.2026) и полному списку конваров игры команды песочницы (kingme, healthpct, hurtme, killme, множители урона и скорости, бессмертие, flex-слоты, усиленные покупки), спавна и карт (selecthero, map dl_midtown/dl_hideout/new_player_basics, changelevel, боты при старте), тренировки ботов (bot_kick_all, citadel_bot_drill 1–16, parry/melee/use_ability/jump, bot_mimic, локальный бот-матч), сеть и лобби (status, connect, disconnect, changeteam, пауза и её отсчёт), камера и HUD (FOV, free roam, inspect mode, cl_showpos, DPS-метр, хитбоксы пуль) и новый раздел «Графика и производительность» (cl_showfps, fps_max, mat_wireframe, r_drawparticles/decals, snd_mute_losefocus, voice_loopback); в источниках раздела — ссылка на Deadlock Wiki
- fix(online): честный счётчик онлайна — клиент раз в минуту берёт свежий снапшот из ветки `live` (её пишет локальный сторож каждые 5 мин), резерв — `main` и `/api/online` функции Яндекса; в шапке видно время данных; `export-data.mjs` подхватывает `data/live.json`; исправлен вызов функции (`?path=/api/player`)
- feat: статическая версия для GitHub Pages — export-data.mjs (JSON + зеркалирование 669 картинок), run-sync.ts, Actions-воркфлоу, Яндекс-функция для «Аккаунта», STATIC_MODE-маппинг, клиентские пагинации лидерборда/новостей, банк квиза целиком; проверено Playwright (verify-static.js, 10/10 PASS)
- 736399f legal: приведение к требованиям законодательства РФ — возрастная маркировка 18+ в шапке и футере (ФЗ-436 ст. 12) с пояснением «игра содержит сцены насилия», модальная политика конфиденциальности (152-ФЗ, 7 разделов), атрибуция Liquipedia (CC BY-SA) и collegedeadlock.com в дисклеймере, public/fonts/FONTS-LICENSE.txt (SIL OFL 1.1), проверка scripts/verify-legal.js
- af92f8b, 007f2bf, 6185e1d — сервисные авто-снапшоты БД/архива
- 69df98d ad57e9e2-241b-4a06-9f84-11681365068a
- d698bb6 feat: квиз «Угадай героя» — 6-й инструмент в разделе «Инструменты»
- b3be172 8acfea2f-dad3-4b2b-8172-47b01ec8e0ff
- 01e07e1 ui: иконка звука рулетки отцентрована в кнопке — .rl-sound теперь inline-flex с justify/align-center (svg стоял на текстовой базовой линии и уезжал), убран двойной размер иконки (класс h-4.5 + инлайн 17px)
- a32b71d 7c970830-f5e9-47a6-89e8-a55dee7338c7
- 42a5add bfbfaeff-195a-404e-be97-f9c63155f606
- 613cf1c ui: видеофон обложки протянут до красной черты — баннер «Свежее обновление» и 6 карточек статистики теперь на том же фоне (низ видео = верхняя кромка рулетки, зазор 0px), затемнение середины ослаблено (0.45→0.42/0.58) чтобы кадр был виден за карточками, у .rl убран margin-top (44px хвост внутри видео)
- 78ca2e2 78438c11-e959-4208-b13c-15c615ce01c0
- 586f8ea ui: кнопка «Свернуть» у результата рулетки — 1207px -> 362px как изначально, чип «Последний результат» возвращает карточку без потери билда и кода; кнопка «Назад» браузера работает по всему сайту: вкладки садятся в историю через pushState (hashchange), карточка героя — через history.state (dlHero), «Назад» закрывает её, «Вперёд» — открывает снова
- 9c64dae 25896f15-a1e9-412f-815a-f204c71fa039
- 1af3dbf ui: обратная связь — реальная почта deadlockru.ru@gmail.com по всем вопросам (футер: ссылка «Обратная связь», золотой адрес в дисклеймере, иконка конверта в соцряду), адрес не рвётся при переносе
- bcd5480 fix: вкладка «Способности» в карточке героя полностью на русском — названия и описания из официальной локализации игры (обогащение в API + синк), {s:hero_name} заменяется именем героя, инлайн-иконки svg/img ужаты до 14px, .highlight подсвечен золотом, врождённые способности — компактные плашки вместо пустых карточек, citadel_ability_* переведены
- ec8b33a ui: иконки легендарных предметов в «Командах» заменены на качественные 200×200 PNG из каталога предметов (shopImage, самохостинг /public/commands), удалены низкокачественные JPEG из гайда Steam; карточка переделана под квадратную иконку
- 3c3ba1c feat: вкладка «Команды» — каталог консольных команд Deadlock: читы песочницы, спавн юнитов, боты и карты, регион, HUD и 17 легендарных предметов (giveitem) с иконками из гайда Steam (самохостинг /public/commands), копирование в один клик, поиск и фильтры, как открыть консоль на F7
- 8933578 ui: бегущая строка матчей замедлена до 100s (40→64→85→100)
- 1f18825 6258d2f9-d681-4b18-9122-51b70a1ae746
- 5a9dc14 feat: рулетка билдов как randomlock — режимы (умный/случайный/полный, хаос/поровну/в один), переролл слотов, порядок прокачки 1-16, линия на матч и код билда, который импортируется прямо в игру (protobuf+zstd+base64, формат Deadlock Browser Build Maker); component_items в каталоге и id способностей в extras; бегущая строка замедлена до 85s
- 25b7c9f 32468bed-016b-485e-af08-cf124612f2d6
- f4a7bcb restore project from /tmp snapshot after sandbox reset
- 58e6416 Initial commit

## Бэклог идей на будущее
PWA (manifest + SW), отдельные SEO-URL героев/новостей + sitemap.xml, избранное (герои/игроки/команды), Telegram-бот/браузерные push о патчах, сравнение двух игроков, RU/EN переключатель, режим «только ульты» и таймер в квизе.
