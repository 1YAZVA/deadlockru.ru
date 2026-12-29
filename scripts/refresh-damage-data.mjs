import fs from 'node:fs/promises';
import path from 'node:path';

const BASE = 'https://api.deadlock-api.com/v1/assets';
const output = path.join(process.cwd(), 'public', 'damage-data.json');

// Only these explicit game modifiers can affect this model.
const modifiers = {
  MODIFIER_VALUE_WEAPON_DAMAGE_INCREASE: 'weapon',
  MODIFIER_VALUE_WEAPON_POWER: 'weapon',
  MODIFIER_VALUE_FIRE_RATE: 'fire',
  MODIFIER_VALUE_AMMO_CLIP_SIZE_PERCENT: 'ammoPct',
  MODIFIER_VALUE_AMMO_CLIP_SIZE: 'ammoFlat',
  MODIFIER_VALUE_TECH_POWER: 'spirit',
  MODIFIER_VALUE_TECH_POWER_PERCENT: 'spiritPct',
  MODIFIER_VALUE_HEALTH_MAX: 'health',
  MODIFIER_VALUE_BASE_HEALTH_PERCENT: 'baseHealthPct',
  MODIFIER_VALUE_HEALTH_MAX_PERCENT: 'healthPct',
  MODIFIER_VALUE_BULLET_ARMOR_DAMAGE_RESIST: 'bulletResist',
  MODIFIER_VALUE_TECH_RESIST: 'spiritResist',
  MODIFIER_VALUE_ALL_DAMAGE_MULTIPLIER: 'allDamage',
};
const num = v => typeof v === 'number' && Number.isFinite(v) ? v :
  typeof v === 'string' && /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v.trim()) ? Number(v) : null;

function collectInnate(item) {
  const keys = new Set((item.tooltip_sections ?? []).filter(s => s.section_type === 'innate')
    .flatMap(s => (s.section_attributes ?? []).flatMap(a => [...(a.properties ?? []), ...(a.elevated_properties ?? []), ...(a.important_properties ?? [])])));
  const bonus = {};
  const conditional = [];
  for (const [k,p] of Object.entries(item.properties ?? {})) {
    const field = modifiers[p.provided_property_type];
    const value = num(p.value);
    if (!field || value == null || value === 0) continue;
    if ((p.tooltip_section === 'innate' || keys.has(k)) && !(p.usage_flags?.length)) {
      if (field === 'bulletResist' || field === 'spiritResist') {
        bonus[field] ??= [];
        bonus[field].push(value);
      } else bonus[field] = (bonus[field] ?? 0) + value;
    } else if (p.usage_flags?.length || ['active','passive'].includes(p.tooltip_section)) {
      conditional.push(p.label || k);
    }
  }
  return { bonus, conditional: [...new Set(conditional)] };
}
function readWeapon(w) {
  const n = key => num(w?.[key]);
  const damage = n('bullet_damage'), pellets = n('bullets'), rate = n('shots_per_second');
  const clip = n('clip_size'), shot = n('damage_per_shot') ?? (damage != null && pellets != null ? damage * pellets : null);
  if (!(damage > 0) || !(shot > 0) || !(rate > 0) || !(clip > 0)) return null;
  const shotRateReload = n('shots_per_second_with_reload');
  const initial = n('reload_single_bullets_initial_delay') ?? 0, reload = n('reload_duration');
  // Normal weapons use the extracted reload time. For shell-by-shell reloads,
  // the time to fill a full magazine is the initial delay plus one reload per shell.
  const fullReload = reload == null || reload < 0 ? (shotRateReload > 0 ? Math.max(0,clip/shotRateReload-clip/rate) : null)
    : w.reload_single_bullets ? initial+clip*reload : reload;
  return { damage, shot, pellets: pellets ?? Math.max(1,shot/damage), rate, clip, reload: fullReload,
    reloadSingle: Boolean(w.reload_single_bullets), reloadPerShell: w.reload_single_bullets ? reload : null,
    reloadInitial: w.reload_single_bullets ? initial : null, crit: n('crit_bonus_start') ?? null };
}
function directAbilities(hero, byClass) {
  return Object.entries(hero.items ?? {}).filter(([key]) => /^signature\d+$/.test(key))
    .flatMap(([,name]) => {
      const item=byClass.get(name);
      if(!item) return [];
      return Object.entries(item.properties ?? {}).flatMap(([key,p]) => {
        const f=p.scale_function;
        const base=num(p.value), scale=num(f?.stat_scale);
        if(f?.class_name !== 'scale_function_tech_damage' ||
           f.specific_stat_scale_type !== 'ETechPower' || base == null || base < 0 || scale == null || scale < 0) return [];
        return [{id:item.class_name+':'+key,name:item.name+' — '+(p.label||key),base,scale}];
      });
    });
}
async function request(url) {
  const r=await fetch(url,{headers:{'Accept':'application/json','User-Agent':'DeadlockRU damage data refresh'},signal:AbortSignal.timeout(20000)});
  if(!r.ok) throw Error('HTTP '+r.status+' '+url);
  return r.json();
}
async function main(){
  try{
    const [heroes,items]=process.argv.length>=4 ? await Promise.all(process.argv.slice(2,4).map(async p=>JSON.parse(await fs.readFile(p,'utf8'))))
      : await Promise.all([request(BASE+'/heroes'),request(BASE+'/items')]);
    if(!Array.isArray(heroes)||!Array.isArray(items)) throw Error('Unexpected game assets schema');
    const byClass=new Map(items.map(item=>[item.class_name,item]));
    const outHeroes={};
    for(const h of heroes.filter(h=>h.player_selectable && !h.disabled)){
      if(!Number.isInteger(h.id)||h.id<=0) continue;
      const weapon=readWeapon(byClass.get(h.items?.weapon_primary)?.weapon_info);
      if(!weapon) continue;
      const stats=h.standard_level_up_upgrades ?? {};
      const raw=h.starting_stats ?? {};
      const costBonus={};
      for(const field of ['weapon','spirit','vitality']) {
        costBonus[field]=(h.cost_bonuses?.[field] ?? []).flatMap(b =>
          num(b.gold_threshold) != null && num(b.bonus) != null && num(b.gold_threshold)>0 ?
          [{threshold:num(b.gold_threshold),bonus:num(b.bonus)}] : []).sort((a,b)=>a.threshold-b.threshold);
      }
      outHeroes[h.id]={name:h.name,weapon,health:num(raw.max_health?.value),weaponPower:num(raw.weapon_power?.value)??0,
        weaponScale:num(raw.weapon_power_scale?.value)??1,
        spirit:num(raw.tech_power?.value)??0,
        bulletPerBoon:num(stats.MODIFIER_VALUE_BASE_BULLET_DAMAGE_FROM_LEVEL)??0,
        healthPerBoon:num(stats.MODIFIER_VALUE_BASE_HEALTH_FROM_LEVEL)??0,
        spiritPerBoon:num(stats.MODIFIER_VALUE_TECH_POWER)??0,
        bulletResistPerBoon:num(stats.MODIFIER_VALUE_BULLET_ARMOR_DAMAGE_RESIST)??0,
        spiritResistPerBoon:num(stats.MODIFIER_VALUE_TECH_RESIST)??0,
        maxBoons:Object.values(h.level_info ?? {}).filter(l=>l.use_standard_upgrade).length,
        costBonus, abilities:directAbilities(h,byClass)};
    }
    const outItems={};
    for(const item of items.filter(i=>i.type==='upgrade' && typeof i.class_name==='string' && i.class_name)){
      const innate=collectInnate(item);
      outItems[item.class_name]={...innate};
    }
    const hc=Object.keys(outHeroes).length, ic=Object.keys(outItems).length;
    if(hc<30||ic<100) throw Error('Unsafe incomplete snapshot '+hc+' heroes / '+ic+' items');
    const generated={source:BASE,generatedAt:new Date().toISOString(),heroes:outHeroes,items:outItems};
    await fs.mkdir(path.dirname(output),{recursive:true});
    const tmp=output+'.tmp';
    await fs.writeFile(tmp,JSON.stringify(generated)+'\n','utf8');
    await fs.rename(tmp,output);
    console.log('Damage assets updated:',hc,'heroes,',ic,'items');
  }catch(e){
    let valid=false;
    try{const fallback=JSON.parse(await fs.readFile(output,'utf8'));valid=Object.keys(fallback.heroes??{}).length>=30&&Object.keys(fallback.items??{}).length>=100}catch{}
    console.warn('Damage asset refresh skipped:',e instanceof Error?e.message:String(e),valid?'; retaining previous valid snapshot':'; no valid snapshot, UI will show unavailable');
    // Keep availability of the main site even if the public upstream API is unavailable.
  }
}
await main();
