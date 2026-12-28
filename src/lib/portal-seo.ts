import type { TabKey } from "@/components/site/header";

export const PORTAL_ROUTES = [
  {
    "slug": "meta",
    "tab": "meta",
    "title": "Мета Deadlock — тир-лист, винрейт и популярность героев",
    "description": "Актуальная мета Deadlock по статистике реальных матчей: сравнивайте винрейт, популярность и результаты героев."
  },
  {
    "slug": "mods",
    "tab": "mods",
    "title": "Моды Deadlock — скины, интерфейс и менеджер модов",
    "description": "Каталог модов Deadlock на русском: скины героев, интерфейс, категории и ссылки на оригинальные страницы авторов. Здесь же можно найти Deadlock Mod Manager."
  },
  {
    "slug": "guides",
    "tab": "guides",
    "title": "Гайды Deadlock — советы, герои и тактика",
    "description": "Русскоязычный раздел гайдов Deadlock: изучайте роли, механики и особенности героев перед матчем."
  },
  {
    "slug": "tools",
    "tab": "tools",
    "title": "Инструменты Deadlock — сравнение героев и калькулятор билдов",
    "description": "Сравнивайте характеристики героев, собирайте билды, изучайте изменения патчей и активные матчи."
  },
  {
    "slug": "build-calculator",
    "tab": "tools",
    "title": "Калькулятор билдов Deadlock — предметы и стоимость сборки",
    "description": "Выберите героя и предметы, проверьте стоимость сборки, распределение по категориям и кривую душ.",
    "tool": "builder"
  },
  {
    "slug": "leaderboard",
    "tab": "leaderboard",
    "title": "Лидерборд Deadlock — рейтинг игроков по регионам",
    "description": "Рейтинг игроков Deadlock по пяти регионам, с героями и местами в таблице."
  },
  {
    "slug": "esports",
    "tab": "esports",
    "title": "Киберспорт Deadlock — турниры, команды и матчи",
    "description": "Турниры, команды и результаты матчей Deadlock. Следите за развитием соревновательной сцены."
  },
  {
    "slug": "commands",
    "tab": "commands",
    "title": "Консольные команды Deadlock на русском",
    "description": "Команды и справочные материалы для настройки и изучения Deadlock."
  }
] as const;
export type PortalRoute = (typeof PORTAL_ROUTES)[number];
export function portalHref(tab: TabKey): string {
  const route = PORTAL_ROUTES.find(r => r.tab === tab);
  return route ? `/${route.slug}/` : tab === "home" ? "/" : `/#${tab}`;
}
