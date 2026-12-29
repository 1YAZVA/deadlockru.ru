/** The Broker holiday event (Valve, 22 Dec 2026): 67 gifts + catalog variants.
 * Source: https://store.steampowered.com/news/app/1422450/view/675140507765047883
 * The asset feed uses normal tier prices and raw class names for these entries.
 * Use exact class names, not cost/name heuristics, so ordinary items remain eligible. */
const BROKER_CLASSES = new Set<string>([
  "upgrade_advent_calendar",
  "upgrade_boxing_day",
  "upgrade_candy_cane_hook",
  "upgrade_charity_kettle",
  "upgrade_christmas_cracker",
  "upgrade_christmas_miracle",
  "upgrade_christmas_morning",
  "upgrade_christmas_snare",
  "upgrade_christmas_truce",
  "upgrade_dash_away_all",
  "upgrade_deep_freeze_rounds",
  "upgrade_eight_maids_a_milking",
  "upgrade_ghost_of_christmas_past",
  "upgrade_ghost_of_christmas_present",
  "upgrade_ghost_of_christmas_yet_to_come",
  "upgrade_gift_exchange",
  "upgrade_gift_of_the_magi",
  "upgrade_gingerbread_man",
  "upgrade_hand_warmers",
  "upgrade_home_for_christmas",
  "upgrade_icicle_drop",
  "upgrade_icicle_rounds",
  "upgrade_jack_in_the_box",
  "upgrade_jolly_old_elf",
  "upgrade_krampusnacht",
  "upgrade_letter_to_santa",
  "upgrade_long_winters_nap",
  "upgrade_lump_of_coal",
  "upgrade_mistletoe",
  "upgrade_naughty_list",
  "upgrade_new_years_countdown",
  "upgrade_no_peeking",
  "upgrade_north_wind",
  "upgrade_not_a_snowman",
  "upgrade_nutcracker",
  "upgrade_peppermint",
  "upgrade_popgun",
  "upgrade_return_to_sender",
  "upgrade_rolling_snowball",
  "upgrade_santas_sleigh",
  "upgrade_santas_suit",
  "upgrade_santas_workshop",
  "upgrade_scrooges_ledger",
  "upgrade_second_helpings",
  "upgrade_secret_santa",
  "upgrade_shake_the_globe",
  "upgrade_six_geese_a_laying",
  "upgrade_six_geese_a_laying_hatched",
  "upgrade_sleigh_bell",
  "upgrade_snow_angel",
  "upgrade_snow_boots",
  "upgrade_snow_day",
  "upgrade_snow_shovel",
  "upgrade_snowblind",
  "upgrade_spiked_eggnog",
  "upgrade_star_of_wonder",
  "upgrade_static_sweater",
  "upgrade_stocking_stuffer",
  "upgrade_stroke_of_midnight",
  "upgrade_sugar_cookie",
  "upgrade_to_all_a_good_night",
  "upgrade_two_turtle_doves",
  "upgrade_ugly_sweater",
  "upgrade_warm_mittens",
  "upgrade_white_elephant",
  "upgrade_white_elephant_gift",
  "upgrade_wind_up_toy",
  "upgrade_wish_you_were_here",
  "upgrade_yule_log",
]);

export function isBrokerItem(item: { className: string }): boolean {
  return BROKER_CLASSES.has(item.className);
}

const BROKER_NAME_OVERRIDES: Record<string, string> = {
  upgrade_new_years_countdown: "New Year's Countdown",
  upgrade_santas_workshop: "Santa's Workshop",
  upgrade_santas_sleigh: "Santa's Sleigh",
  upgrade_santas_suit: "Santa's Suit",
  upgrade_scrooges_ledger: "Scrooge's Ledger",
  upgrade_long_winters_nap: "Long Winter's Nap",
  upgrade_six_geese_a_laying_hatched: "Six Geese A-Laying (Hatched)",
  upgrade_six_geese_a_laying: "Six Geese A-Laying",
  upgrade_eight_maids_a_milking: "Eight Maids a-Milking",
};

/** Display fallback only; keep raw class name/id unchanged for existing URLs. */
export function displayItemName(item: { className: string; name: string }): string {
  if (!isBrokerItem(item) || !item.name.startsWith("upgrade_")) return item.name;
  return BROKER_NAME_OVERRIDES[item.className] ?? item.className.replace(/^upgrade_/, "").split("_").map(w => w.charAt(0).toUpperCase()+w.slice(1)).join(" ");
}

export function displayItemRussianName(item: { className: string; nameRu?: string }): string | undefined {
  return isBrokerItem(item) && item.nameRu?.startsWith("upgrade_") ? undefined : item.nameRu;
}
