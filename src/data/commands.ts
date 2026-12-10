/** Консольные команды Deadlock — кураторские данные портала.
 *  Источники (проверено вручную, декабрь 2026):
 *  – Deadlock Wiki «Console commands»: deadlock.wiki/Console_commands (обновлён 09.12.2026)
 *  – Полный список конваров игры:    deadlock.wiki/Data:Convars.json
 *  – Гайд «Команды легендарных предметов»: steamcommunity.com/sharedfiles/filedetails/?id=3697702292
 *  – Гайд «Deadlock Console Commands»:     steamcommunity.com/sharedfiles/filedetails/?id=3366257359
 *  Иконки легендарных предметов — из гайда, лежат локально в /public/commands (самохостинг для РФ). */

export type CommandCat = "sandbox" | "spawn" | "bots" | "region" | "hud" | "engine" | "legendary";

export const CAT_LABELS: Record<CommandCat, string> = {
  sandbox: "Читы песочницы",
  spawn: "Спавн и карты",
  bots: "Боты и тренировка",
  region: "Сеть, лобби и регион",
  hud: "Интерфейс и камера",
  engine: "Графика и производительность",
  legendary: "Легендарные предметы",
};

export interface CommandEntry {
  cmd: string;
  nameRu: string;
  nameEn?: string;
  desc: string;
  cat: CommandCat;
  img?: string;
  danger?: boolean;
}

/** Порядок категорий в интерфейсе */
export const CAT_ORDER: CommandCat[] = ["sandbox", "spawn", "bots", "region", "hud", "engine", "legendary"];

export const COMMANDS: CommandEntry[] = [
  // ---------- Читы песочницы ----------
  { cmd: "sv_cheats 1", nameRu: "Включить читы", desc: "Мастер-ключ для чит-команд. Работает в песочнице и приватных лобби; на официальных серверах матчей заблокирован.", cat: "sandbox", danger: true },
  { cmd: "citadel_hero_testing_enabled 1", nameRu: "Меню песочницы", desc: "Включает меню тестирования героев: выбор любого героя, прокачка и предметы без ограничений.", cat: "sandbox" },
  { cmd: "citadel_hero_testing_infinite_money", nameRu: "Бесконечные души", desc: "Бесконечный запас душ в режиме песочницы — покупай что угодно.", cat: "sandbox" },
  { cmd: "citadel_give_gold X", nameRu: "Выдать души", desc: "Даёт указанное количество душ. Вместо X подставь число, например citadel_give_gold 50000.", cat: "sandbox", danger: true },
  { cmd: "host_timescale X", nameRu: "Скорость игры", desc: "Меняет темп матча: 1 — обычная скорость, 2 — вдвое быстрее, 0.5 — замедление.", cat: "sandbox", danger: true },
  { cmd: "citadel_trooper_force_idle 1", nameRu: "Отключить крипов", desc: "Крифы, казармы и нейтралы перестают двигаться и атаковать — карта полностью пустая.", cat: "sandbox" },
  { cmd: "trooper_kill_all", nameRu: "Убить всех крипов", desc: "Мгновенно уничтожает всех крипов на линии (нейтралов не трогает).", cat: "sandbox" },
  { cmd: "dump_hero_names", nameRu: "Имена героев", desc: "Выводит внутренние имена всех героев — нужны для команд спавна вроде citadel_create_unit.", cat: "sandbox" },
  { cmd: "cl_ent_actornames", nameRu: "Имена объектов", desc: "Показывает служебные имена всех объектов карты прямо над ними.", cat: "sandbox" },
  { cmd: "kingme", nameRu: "Режим короля", desc: "Выдаёт 1,2 млн душ и прокачивает все способности до максимума. Требует sv_cheats 1.", cat: "sandbox", danger: true },
  { cmd: "healthpct 100", nameRu: "Здоровье в процентах", desc: "Ставит здоровье в процентах от максимума (0–100). Удобно, чтобы тестировать предметы на низком HP.", cat: "sandbox" },
  { cmd: "hurtme 25", nameRu: "Нанести себе урон", desc: "Наносит указанный урон (без числа — 10). Для проверки вампиризма, лечения и щитов.", cat: "sandbox" },
  { cmd: "killme", nameRu: "Убить себя", desc: "Мгновенно убивает героя — быстрый респавн в песочнице, чтобы проверить тайминги.", cat: "sandbox" },
  { cmd: "kill <цель>", nameRu: "Убить цель", desc: "Убивает указанного NPC или игрока: подставь имя из dump_hero_names или ник. Убирает лишних ботов с площадки.", cat: "sandbox" },
  { cmd: "citadel_allow_purchasing_anywhere true", nameRu: "Покупки где угодно", desc: "Разрешает покупать предметы в любой точке карты, а не только в магазине. Отключить: false.", cat: "sandbox" },
  { cmd: "citadel_ability_cooldown_max 2", nameRu: "Кулдауны по 2 секунды", desc: "Все способности перезаряжаются не дольше указанного времени. 0 — вернуть обычные кулдауны.", cat: "sandbox" },
  { cmd: "citadel_dps_multiplier 2", nameRu: "Множитель урона", desc: "Умножает весь твой урон — и оружия, и способностей. 1 — обычный, 2 — вдвое больше.", cat: "sandbox" },
  { cmd: "citadel_weapon_damage_multiplier 2", nameRu: "Множитель урона оружия", desc: "Умножает только урон оружия, способности не трогает. 1 — обычный.", cat: "sandbox" },
  { cmd: "citadel_player_move_speed_scale 2", nameRu: "Множитель скорости", desc: "Ускоряет или замедляет передвижение игроков. 1 — обычная скорость.", cat: "sandbox" },
  { cmd: "citadel_rapid_stamina_regen true", nameRu: "Быстрая стамина", desc: "Стамена восстанавливается почти мгновенно — можно спамить рывки и прыжки. Выключить: false.", cat: "sandbox" },
  { cmd: "citadel_enable_no_hero_death", nameRu: "Бессмертие", desc: "Здоровье не опускается ниже 1. Выключить: citadel_disable_no_hero_death.", cat: "sandbox" },
  { cmd: "citadel_disable_no_hero_death", nameRu: "Снять бессмертие", desc: "Возвращает обычные правила смерти после citadel_enable_no_hero_death.", cat: "sandbox" },
  { cmd: "citadel_unlock_flex_slots", nameRu: "Все flex-слоты", desc: "Открывает дополнительные слоты предметов. Можно указать номер команды (0 или 1), без номера — обеим.", cat: "sandbox" },
  { cmd: "citadel_hero_testing_legendary_items true", nameRu: "Легендарки в магазине", desc: "Показывает легендарные предметы в магазине песочницы (Hero Testing). Выключить: false.", cat: "sandbox" },
  { cmd: "citadel_item_purchases_force_enhanced true", nameRu: "Усиленные покупки", desc: "Все покупаемые и драфтуемые предметы сразу усиленные. Выключить: false.", cat: "sandbox" },
  { cmd: "citadel_pregame_duration 30", nameRu: "Длительность отсчёта", desc: "Сколько секунд длится отсчёт перед стартом матча (по умолчанию 10).", cat: "sandbox" },
  { cmd: "citadel_spawn_nearby_neutrals", nameRu: "Респавн нейтралов", desc: "Мгновенно возрождает нейтралов в ближайших лагерях — не нужно ждать таймер.", cat: "sandbox" },
  { cmd: "spawn_hero_testing_controller", nameRu: "Панель тестирования", desc: "Добавляет в интерфейс инструменты тестирования героя, если меню песочницы не появилось.", cat: "sandbox" },

  // ---------- Спавн юнитов ----------
  { cmd: "citadel_create_unit <hero> <team>", nameRu: "Заспавнить героя", desc: "Создаёт героя по имени и стороне. Стороны: sapphire (синие), amber (жёлтые), neutral. Пример: citadel_create_unit dynamo sapphire.", cat: "spawn" },
  { cmd: "citadel_spawn_all_heroes_in_a_line", nameRu: "Все герои в ряд", desc: "Ставит всех героев игры в одну линию — удобно для скриншотов и сравнения моделей.", cat: "spawn" },
  { cmd: "npc_create neutral_trooper_weak", nameRu: "Нейтралы Т1", desc: "Спавнит слабых нейтральных крипов первого тира.", cat: "spawn" },
  { cmd: "npc_create neutral_trooper_strong", nameRu: "Нейтралы Т2", desc: "Спавнит сильных нейтралов второго тира.", cat: "spawn" },
  { cmd: "npc_create neutral_trooper_normal", nameRu: "Нейтралы Т3", desc: "Спавнит нейтралов третьего тира.", cat: "spawn" },
  { cmd: "ent_create citadel_item_pickup", nameRu: "Урна душ", desc: "Создаёт урну душ в точке, куда смотрит камера.", cat: "spawn" },
  { cmd: "ent_create citadel_item_pickup_rejuv", nameRu: "Кристалл омоложения", desc: "Спавнит Rejuv-кристалл — как после смерти верхнего персонажа.", cat: "spawn" },
  { cmd: "npc_create npc_super_neutral", nameRu: "Мид-босс", desc: "Спавнит большого нейтрала (Mid-boss) рядом с местом вызова.", cat: "spawn" },
  { cmd: "selecthero <hero>", nameRu: "Выбрать героя", desc: "Меняет героя по внутреннему имени из dump_hero_names. Нужен экран выбора героя или включённый citadel_hero_testing_enabled.", cat: "spawn" },
  { cmd: "citadel_spawn_practice_bots true", nameRu: "Спавн ботов при старте", desc: "Включает появление тренировочных ботов в начале матча. Выключить: false.", cat: "spawn" },
  { cmd: "citadel_spawn_practice_bots_count 12", nameRu: "Сколько ботов", desc: "Количество ботов, которые добиваются до полных составов 6 на 6.", cat: "spawn" },
  { cmd: "map dl_hideout", nameRu: "Хайдаут", desc: "Загружает лобби-карту Hideout — безопасное место для тестов без матча.", cat: "spawn" },
  { cmd: "map dl_midtown", nameRu: "Основная карта", desc: "Загружает главную карту мультиплеера Midtown.", cat: "spawn" },
  { cmd: "map new_player_basics", nameRu: "Обучающая карта", desc: "Загружает карту новичка с базовыми механиками.", cat: "spawn" },
  { cmd: "changelevel dl_midtown", nameRu: "Сменить карту без кика", desc: "Перезапускает матч на другой карте, не выкидывая подключённых игроков.", cat: "spawn" },

  // ---------- Боты и карты ----------
  { cmd: "exec citadel_botmatch_practice_6v6_hard.cfg", nameRu: "Матч с ботами 6v6", desc: "Запускает тренировочный матч против ботов 6 на 6 на максимальной сложности.", cat: "bots" },
  { cmd: "map street_test", nameRu: "Новая карта", desc: "Загружает тестовую карту. Если игра не находит её, попробуйте вариант map streets_test.", cat: "bots" },
  { cmd: "bot_kick_all", nameRu: "Выгнать всех ботов", desc: "Убирает всех ботов из матча — удобно, чтобы освободить слоты для людей.", cat: "bots" },
  { cmd: "exec citadel_botmatch_practice_6v6", nameRu: "Конфиг ботмата 6×6", desc: "Загружает стандартный конфиг тренировки против ботов 6 на 6 без привязки к сложности.", cat: "bots" },
  { cmd: "citadel_solo_bot_match false", nameRu: "Заморозить ботов", desc: "Выключает автопилот ботов: они стоят на месте, пока не включишь снова. Включается бот-конфигами.", cat: "bots" },
  { cmd: "citadel_bot_drill 1", nameRu: "Тренировочный бот", desc: "Спавнит бота-«дрилла»: 1 — Danny, 2 — Vindicta, 3 — Abrams, 4 — Grey Talon и так до 16 (McGinnis). Число — номер сценария.", cat: "bots" },
  { cmd: "citadel_bot_melee 2", nameRu: "Бот бьёт в ближнем бою", desc: "Бот непрерывно атакует вплотную: 1 — лёгкий удар, 2 — тяжёлый. 0 — выключить.", cat: "bots" },
  { cmd: "citadel_bot_parry true", nameRu: "Бот парирует", desc: "Бот постоянно парирует — тренировка тайминга парирования. Выключить: false.", cat: "bots" },
  { cmd: "citadel_bot_use_ability 1", nameRu: "Бот жмёт способности", desc: "Бот использует способности, как только они готовы. 0 — выключить.", cat: "bots" },
  { cmd: "citadel_bot_jump true", nameRu: "Бот прыгает", desc: "Заставляет ботов непрерывно прыгать — проверка аима по движущейся цели. Выключить: false.", cat: "bots" },
  { cmd: "citadel_bot_match_host_locally true", nameRu: "Локальный бот-матч", desc: "Хостит тренировочный матч на твоём ПК, а не на серверах Valve — можно играть без интернета.", cat: "bots" },
  { cmd: "bot_mimic 1", nameRu: "Боты повторяют за тобой", desc: "Боты копируют твои действия. Вместе с записью удобно репетировать билды и ротации.", cat: "bots" },

  // ---------- Сеть и регион ----------
  { cmd: "citadel_region_override 0", nameRu: "Сервера США", desc: "Переключает матчмейкинг на американские сервера. Отменить: citadel_region_override -1.", cat: "region" },
  { cmd: "citadel_region_override 1", nameRu: "Сервера Европы", desc: "Переключает матчмейкинг на европейские сервера — актуально для игры из РФ: пинг ниже, чем на США.", cat: "region" },
  { cmd: "citadel_region_override -1", nameRu: "Регион автоматически", desc: "Отменяет ручной выбор региона и возвращает автоподбор сервера.", cat: "region" },
  { cmd: "status", nameRu: "Свой Steam ID", desc: "Показывает твой Steam ID и данные сервера. Нужен, чтобы подключить друзей к кастомному лобби.", cat: "region" },
  { cmd: "connect [A:1:...]", nameRu: "Подключиться к лобби", desc: "Заходит на кастомный сервер по ID хоста из команды status. Вставь строку целиком, включая квадратные скобки.", cat: "region" },
  { cmd: "disconnect", nameRu: "Выйти из матча", desc: "Отключает от текущего матча и возвращает в меню.", cat: "region" },
  { cmd: "changeteam 0", nameRu: "Сменить команду", desc: "Открывает меню выбора команды и героя: 0 — меню, 1 — наблюдатели, 2 и 3 — стороны матча.", cat: "region" },
  { cmd: "citadel_pause", nameRu: "Пауза матча", desc: "Ставит матч на паузу в кастомном лобби. В самой игре работает клавиша P.", cat: "region" },
  { cmd: "citadel_unpause_countdown 10", nameRu: "Отсчёт после паузы", desc: "Сколько секунд длится обратный отсчёт после снятия паузы (по умолчанию 3).", cat: "region" },

  // ---------- Интерфейс и камера ----------
  { cmd: "citadel_hud_visible false", nameRu: "Скрыть интерфейс", desc: "Полностью убирает HUD — идеально для скриншотов и съёмки в спектаторе. Вернуть: citadel_hud_visible true.", cat: "hud" },
  { cmd: "cl_lock_camera true", nameRu: "Закрепить камеру", desc: "Фиксирует камеру в выбранной точке для постановочных кадров. Требует сначала ввести sv_cheats 1.", cat: "hud" },
  { cmd: "citadel_camera_fov 90", nameRu: "Угол обзора", desc: "Меняет FOV камеры. По умолчанию 75, для широкого кадра ставь 90–110.", cat: "hud" },
  { cmd: "citadel_camera_free_roam 1", nameRu: "Свободная камера", desc: "Отвязывает камеру от героя: 1 — свободный полёт, 2 — полёт с управлением WASD. Вернуть: 0.", cat: "hud" },
  { cmd: "citadel_camera_inspect_mode 1", nameRu: "Орбита вокруг героя", desc: "Камера вращается вокруг персонажа для скриншотов. 2 — камера на месте, но героем можно управлять.", cat: "hud" },
  { cmd: "cl_showpos 1", nameRu: "Координаты на экране", desc: "Показывает позицию и скорость героя в углу экрана — пригодится для постановки кадра.", cat: "hud" },
  { cmd: "hud_damagemeter true", nameRu: "DPS у прицела", desc: "Показывает текущий урон в секунду рядом с прицелом. Выключить: false.", cat: "hud" },
  { cmd: "citadel_show_bullet_lag_compensation 0.5", nameRu: "Хитбоксы пуль", desc: "Подсвечивает хитбоксы при лаг-компенсации: зелёный — клиент, красный — сервер. 0 — выключить.", cat: "hud" },
  { cmd: "citadel_unit_status_use_new true", nameRu: "Новые полоски здоровья", desc: "Включает экспериментальные полоски здоровья над юнитами. Выключить: false.", cat: "hud" },

  // ---------- Графика и производительность ----------
  { cmd: "cl_showfps 1", nameRu: "Счётчик FPS", desc: "FPS вверху экрана: 1 — обычный, 2 — сглаженный, 3 — задержка сервера, 4 — FPS с записью в лог.", cat: "engine" },
  { cmd: "fps_max 144", nameRu: "Лимит FPS", desc: "Ограничивает частоту кадров под свой монитор. 0 — без ограничения, по умолчанию 120.", cat: "engine" },
  { cmd: "mat_wireframe 1", nameRu: "Каркас карты", desc: "Каркасный режим: 1 — только геометрия, 2 — полупрозрачная. Помогает разбирать прострелы и коллизии.", cat: "engine" },
  { cmd: "r_drawparticles false", nameRu: "Отключить частицы", desc: "Убирает частицы эффектов — заметный прирост FPS на слабых ПК. Вернуть: true.", cat: "engine" },
  { cmd: "r_drawdecals false", nameRu: "Отключить декали", desc: "Убирает следы, пятна и прочие наклейки на поверхностях ради производительности.", cat: "engine" },
  { cmd: "snd_mute_losefocus false", nameRu: "Звук в фоне", desc: "Не глушит игру, когда окно теряет фокус — удобно для стрима и второго монитора.", cat: "engine" },
  { cmd: "voice_loopback true", nameRu: "Проверка микрофона", desc: "Ты слышишь сам себя — так проверяют, что голосовой чат и микрофон работают.", cat: "engine" },

  // ---------- Легендарные предметы (giveitem) ----------
  { cmd: "giveitem upgrade_runed_gauntlets", nameRu: "Рунные рукавицы", nameEn: "Runed Gauntlets", desc: "Легендарный предмет: усиленные атаки в ближнем бою.", cat: "legendary", img: "/commands/runed_gauntlets.png" },
  { cmd: "giveitem upgrade_infinite_rounds", nameRu: "Бесконечные патроны", nameEn: "Infinite Rounds", desc: "Легендарный предмет: патроны, пробивающие броню.", cat: "legendary", img: "/commands/infinite_rounds.png" },
  { cmd: "giveitem upgrade_eldritch_shot", nameRu: "Терзающий выстрел", nameEn: "Haunting Shot", desc: "Легендарный предмет: проклятые пули, давящие на духовную защиту.", cat: "legendary", img: "/commands/eldritch_shot.png" },
  { cmd: "giveitem upgrade_shadow_strike", nameRu: "Теневой удар", nameEn: "Shadow Strike", desc: "Легендарный предмет: удары из тени с замедлением.", cat: "legendary", img: "/commands/shadow_strike.png" },
  { cmd: "giveitem upgrade_unstable_concoction", nameRu: "Нестабильный отвар", nameEn: "Unstable Concoction", desc: "Легендарный предмет: бомба-отвар с уроном по площади.", cat: "legendary", img: "/commands/unstable_concoction.png" },
  { cmd: "giveitem upgrade_eternal_gift", nameRu: "Вечный дар", nameEn: "Eternal Gift", desc: "Легендарный предмет: усиление лечения и ауры поддержки.", cat: "legendary", img: "/commands/eternal_gift.png" },
  { cmd: "giveitem upgrade_shrink_ray", nameRu: "Луч уменьшения", nameEn: "Shrink Ray", desc: "Легендарный предмет: луч, уменьшающий и ослабляющий цель.", cat: "legendary", img: "/commands/shrink_ray.png" },
  { cmd: "giveitem upgrade_mystical_piano", nameRu: "Мистическое фортепиано", nameEn: "Mystical Piano", desc: "Легендарный предмет: музыкальные волны с уроном.", cat: "legendary", img: "/commands/mystical_piano.png" },
  { cmd: "giveitem upgrade_omnicharge_pendant 0", nameRu: "Кулон всезаряда", nameEn: "Omnicharge Pendant", desc: "Легендарный предмет. Уровень задаётся числом 0–3: giveitem upgrade_omnicharge_pendant 3.", cat: "legendary", img: "/commands/omnicharge_pendant.png" },
  { cmd: "giveitem upgrade_prism_blast", nameRu: "Призматический взрыв", nameEn: "Prism Blast", desc: "Легендарный предмет: призменный залп по площади.", cat: "legendary", img: "/commands/prism_blast.png" },
  { cmd: "giveitem upgrade_nullification_aura", nameRu: "Аура аннулирования", nameEn: "Nullification Aura", desc: "Легендарный предмет: аура, гасящая вражеские снаряды и эффекты.", cat: "legendary", img: "/commands/nullification_aura.png" },
  { cmd: "giveitem upgrade_cloak_of_opportunity", nameRu: "Плащ возможностей", nameEn: "Cloak of Opportunity", desc: "Легендарный предмет: невидимость и рывок при выходе из тени.", cat: "legendary", img: "/commands/cloak_of_opportunity.png" },
  { cmd: "giveitem upgrade_electric_slippers", nameRu: "Электротапки", nameEn: "Electric Slippers", desc: "Легендарный предмет: электрические скольжения и рывки.", cat: "legendary", img: "/commands/electric_slippers.png" },
  { cmd: "giveitem upgrade_celestial_guidance", nameRu: "Небесное благословение", nameEn: "Celestial Blessing", desc: "Легендарный предмет: благословение с защитой и ускорением союзников.", cat: "legendary", img: "/commands/celestial_guidance.png" },
  { cmd: "giveitem upgrade_icarus_wings", nameRu: "Крылья серафима", nameEn: "Seraphim Wings", desc: "Легендарный предмет: полёт и управляемое планирование.", cat: "legendary", img: "/commands/icarus_wings.png" },
  { cmd: "giveitem upgrade_patrons_blessing", nameRu: "Мистическая связь", nameEn: "Mystic Conduit", desc: "Легендарный предмет: канал-связь между героями с передачей эффектов.", cat: "legendary", img: "/commands/patrons_blessing.png" },
  { cmd: "giveitem upgrade_shivas_bracelet 0", nameRu: "Морозящий амулет", nameEn: "Frostbite Charm", desc: "Легендарный предмет. Уровень задаётся числом 0–3: giveitem upgrade_shivas_bracelet 3.", cat: "legendary", img: "/commands/shivas_bracelet.png" },
];

/** Шаги «как открыть консоль» */
export const HOWTO_STEPS = [
  { n: 1, title: "Открой консоль на F7", text: "В игре нажми F7 — откроется консоль разработчика Source 2. Второй раз F7 — закрыть." },
  { n: 2, title: "Включи читы в лобби", text: "В песочнице или лобби с ботами введи sv_cheats 1 — после этого работают чит-команды и giveitem." },
  { n: 3, title: "Вставь команду и Enter", text: "Скопируй команду из каталога ниже кнопкой «Копировать», вставь в консоль (Ctrl+V) и нажми Enter." },
];
