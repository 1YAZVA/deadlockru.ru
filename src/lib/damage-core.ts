// Pure model for the game-only build comparator. No network or UI dependencies.
export type WeaponAsset = {
  damage:number; shot:number; pellets:number; rate:number; clip:number; reload:number|null;
  reloadSingle:boolean; reloadPerShell:number|null; reloadInitial:number|null; crit:number|null;
};
type Threshold={threshold:number;bonus:number};
export type AbilityAsset={id:string;name:string;base:number;scale:number};
export type DamageHero={
  name:string;weapon:WeaponAsset;health:number|null;weaponPower:number;weaponScale:number;spirit:number;
  bulletPerBoon:number;healthPerBoon:number;spiritPerBoon:number;bulletResistPerBoon:number;spiritResistPerBoon:number;
  maxBoons:number;costBonus:Record<'weapon'|'spirit'|'vitality',Threshold[]>;abilities:AbilityAsset[];
};
type BonusKey='weapon'|'fire'|'ammoPct'|'ammoFlat'|'spirit'|'spiritPct'|'health'|'baseHealthPct'|'healthPct'|'allDamage';
export type DamageItem={bonus:Partial<Record<BonusKey,number>>&{bulletResist?:number[];spiritResist?:number[]};conditional:string[]};
export type DamageSnapshot={source:string;generatedAt:string;heroes:Record<number,DamageHero>;items:Record<string,DamageItem>};
export type BuildItem={id:string;className:string;slotType:string;cost:number;components?:string[];isActive:boolean};
export type DamageScenario={boons:number;bulletResist:number;spiritResist:number;accuracy:number;targetHealth:number;ability?:{base:number;scale:number;hits:number}};
const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,Number.isFinite(v)?v:lo));
export function investmentBonus(thresholds:Threshold[],spent:number){let bonus=0;for(const t of thresholds)if(t.threshold<=spent)bonus=t.bonus;return bonus}
export function combineResists(values:number[]){return 100*(1-values.reduce((mult,n)=>mult*(1-clamp(n,-100,95)/100),1))}
export function totalCost(items:BuildItem[]){return items.reduce((sum,i)=>sum+Math.max(0,i.cost||0),0)}
export function componentClosure(item:BuildItem,byClass:Map<string,BuildItem>,seen=new Set<string>()):Set<string>{
  for(const name of item.components??[]){if(seen.has(name))continue;seen.add(name);const sub=byClass.get(name);if(sub)componentClosure(sub,byClass,seen)}return seen;
}
export function chooseUpgrade(picked:string[],item:BuildItem,itemById:Map<string,BuildItem>,maxSlots:number){
  if(picked.includes(item.id))return picked.filter(id=>id!==item.id);
  const byClass=new Map([...itemById.values()].map(i=>[i.className,i]));
  const consumes=componentClosure(item,byClass);
  // Upgrading replaces old purchased components; the full asset cost already includes them.
  const remaining=picked.filter(id=>{const old=itemById.get(id);return !old||!consumes.has(old.className)});
  if(remaining.length>=maxSlots)return picked;
  return [...remaining,item.id];
}
export function calculateBuild(hero:DamageHero,items:BuildItem[],itemData:Record<string,DamageItem>,scenario:DamageScenario){
  const b:Record<BonusKey,number>={weapon:0,fire:0,ammoPct:0,ammoFlat:0,spirit:0,spiritPct:0,health:0,baseHealthPct:0,healthPct:0,allDamage:0};
  const bulletResists:number[]=[],spiritResists:number[]=[],unknown:string[]=[],conditional:string[]=[];
  const spent={weapon:0,spirit:0,vitality:0};
  for(const i of items){
    if(i.slotType in spent)spent[i.slotType as keyof typeof spent]+=Math.max(0,i.cost||0);
    const data=itemData[i.className];
    if(!data){unknown.push(i.className);continue}
    for(const k of Object.keys(b) as BonusKey[])b[k]+=data.bonus[k]??0;
    bulletResists.push(...(data.bonus.bulletResist??[]));spiritResists.push(...(data.bonus.spiritResist??[]));
    if(data.conditional.length)conditional.push(i.className);
  }
  const boons=clamp(scenario.boons,0,Math.max(hero.maxBoons,0));
  const investWeapon=investmentBonus(hero.costBonus.weapon,spent.weapon),investSpirit=investmentBonus(hero.costBonus.spirit,spent.spirit),investVitality=investmentBonus(hero.costBonus.vitality,spent.vitality);
  const weaponPower=(hero.weaponPower+b.weapon+investWeapon)*hero.weaponScale;
  const spirit=Math.max(0,(hero.spirit+hero.spiritPerBoon*boons+b.spirit+investSpirit)*(1+b.spiritPct/100));
  const baseHealth=hero.health==null?null:hero.health+hero.healthPerBoon*boons;
  const health=baseHealth==null?null:Math.max(0,(baseHealth*(1+(investVitality+b.baseHealthPct)/100)+b.health)*(1+b.healthPct/100));
  const baseShot=hero.weapon.shot+hero.bulletPerBoon*boons*hero.weapon.pellets;
  const shotRaw=Math.max(0,baseShot*(1+weaponPower/100)*(1+b.allDamage/100));
  const shot=shotRaw*(1-clamp(scenario.bulletResist,-100,95)/100);
  const hit=clamp(scenario.accuracy,0,100)/100;
  const rate=Math.max(.001,hero.weapon.rate*(1+b.fire/100));
  const clip=Math.max(1,Math.ceil((hero.weapon.clip+b.ammoFlat)*(1+b.ammoPct/100)));
  const reload=hero.weapon.reloadSingle&&hero.weapon.reloadPerShell!=null?
    (hero.weapon.reloadInitial??0)+clip*hero.weapon.reloadPerShell:hero.weapon.reload;
  const burst=shot*hit*rate;
  const sustained=reload!=null?shot*hit*clip/(clip/rate+Math.max(0,reload)):null;
  const ability=scenario.ability?Math.max(0,scenario.ability.base+scenario.ability.scale*spirit)*Math.max(0,scenario.ability.hits)*(1+b.allDamage/100)*(1-clamp(scenario.spiritResist,-100,95)/100):null;
  const ownBulletResist=combineResists([hero.bulletResistPerBoon*boons,...bulletResists]);
  const ownSpiritResist=combineResists([hero.spiritResistPerBoon*boons,...spiritResists]);
  const targetHealth=clamp(scenario.targetHealth,1,100000);
  return {cost:totalCost(items),spent,investWeapon,investSpirit,investVitality,boons,weaponPower,spirit,health,ownBulletResist,ownSpiritResist,
    shotRaw,shot,rate,clip,reload,burst,sustained,ability,approxTime:sustained&&sustained>0?targetHealth/sustained:null,unknown,conditional};
}
export function affordabilityLevel(levels:Record<string,{required_gold?:number}>|undefined,cost:number){
  if(!levels||cost<=0)return null;
  const rows=Object.entries(levels).flatMap(([k,v])=>Number.isFinite(Number(k))&&typeof v.required_gold==='number'&&Number.isFinite(v.required_gold)?[{level:Number(k),souls:v.required_gold}]:[]).sort((a,b)=>a.level-b.level);
  // required_gold is already cumulative in assets. Do not accumulate it again.
  return rows.find(r=>r.souls>=cost)??null;
}
