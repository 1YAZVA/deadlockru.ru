export type HistoryRow = {matchId:number;heroId:number;date:string;outcome:"w"|"l"|"u";kda:string;souls:number|null;duration:string;delta:number|null;startTime?:number};
export type HeroSummary = {heroId:number;matches:number;wr:number|null;soulsPerMin:number|null};
export type NormalizedRank = {tier:number;subrank:number;badge:number};
export const MIN_HERO_SAMPLE=5;
const finite=(v:unknown): v is number=>typeof v==="number"&&Number.isFinite(v);
export const validAccountId=(id:unknown):id is number=>finite(id)&&Number.isInteger(id)&&id>0&&id<=4294967295;

// RankResponse badge is tier * 10 + subrank. Old proxy mistakenly expects tier, not rank.
export function normalizeRank(raw:unknown):NormalizedRank|null{
  if(!raw||typeof raw!=="object")return null;
  const badge=(raw as Record<string,unknown>).badge;
  if(!finite(badge)||!Number.isInteger(badge)||badge<=0)return null;
  const tier=Math.floor(badge/10),subrank=badge%10;
  return tier>=1&&tier<=11&&subrank>=1&&subrank<=6?{tier,subrank,badge}:null;
}
export function parseKda(raw:unknown):[number,number,number]|null{
  if(typeof raw!=="string"||!/^\d+\s*\/\s*\d+\s*\/\s*\d+$/.test(raw))return null;
  const n=raw.split("/").map(Number);
  return n.every(x=>Number.isSafeInteger(x)&&x>=0)?[n[0],n[1],n[2]]:null;
}
export function parseDuration(raw:unknown):number|null{
  if(typeof raw!=="string")return null;
  const m=raw.match(/^(\d+):([0-5]\d)$/);
  if(!m)return null;
  const n=Number(m[1])*60+Number(m[2]);
  return Number.isSafeInteger(n)&&n>0?n:null;
}
export function normalizeRows(raw:unknown):HistoryRow[]{
  if(!Array.isArray(raw))return [];
  const seen=new Set<number>(),rows:HistoryRow[]=[];
  for(const r of raw){
    if(!r||!Number.isSafeInteger(r.matchId)||r.matchId<=0||!Number.isInteger(r.heroId)||r.heroId<1||seen.has(r.matchId))continue;
    seen.add(r.matchId);
    rows.push({matchId:r.matchId,heroId:r.heroId,date:typeof r.date==="string"?r.date:"—",outcome:r.outcome==="w"||r.outcome==="l"?r.outcome:"u",
      kda:parseKda(r.kda)?r.kda:"—",souls:finite(r.souls)&&r.souls>=0?r.souls:null,
      duration:parseDuration(r.duration)!=null?r.duration:"—",delta:finite(r.delta)?r.delta:null,
      startTime:finite(r.startTime)&&r.startTime>0?r.startTime:undefined});
  }
  // Old Yandex rows have localized dates only; preserve API order instead of guessing year/date.
  if(rows.length&&rows.every(r=>r.startTime!=null))rows.sort((a,b)=>b.startTime!-a.startTime!||b.matchId-a.matchId);
  return rows;
}
export function normalizeHeroSummaries(raw:unknown):HeroSummary[]{
  if(!Array.isArray(raw))return [];
  const seen=new Set<number>();
  return raw.flatMap(h=>{
    if(!h||!Number.isInteger(h.heroId)||h.heroId<=0||!Number.isInteger(h.matches)||h.matches<=0||seen.has(h.heroId))return [];
    seen.add(h.heroId);
    return [{heroId:h.heroId,matches:h.matches,wr:finite(h.wr)&&h.wr>=0&&h.wr<=100?h.wr:null,
      soulsPerMin:finite(h.soulsPerMin)&&h.soulsPerMin>0?h.soulsPerMin:null}];
  });
}
export function summarizeRows(rows:HistoryRow[]){
  let wins=0,losses=0,k=0,d=0,a=0,kdaMatches=0,economySeconds=0,economySouls=0,economyMatches=0;
  let deathSeconds=0,deathCount=0,durationSeconds=0,durationMatches=0;
  for(const r of rows){
    if(r.outcome==="w")wins++;else if(r.outcome==="l")losses++;
    const duration=parseDuration(r.duration),kda=parseKda(r.kda);
    if(duration!=null){durationSeconds+=duration;durationMatches++}
    if(kda){k+=kda[0];d+=kda[1];a+=kda[2];kdaMatches++;if(duration&&duration>=60){deathCount+=kda[1];deathSeconds+=duration}}
    if(duration&&duration>=60&&finite(r.souls)&&r.souls>0){economySeconds+=duration;economySouls+=r.souls;economyMatches++}
  }
  const known=wins+losses;
  return {count:rows.length,wins,losses,unknown:rows.length-known,known,winRate:known?Math.round(wins*1000/known)/10:null,
    kda:kdaMatches?(k+a)/Math.max(1,d):null,killsPerMatch:kdaMatches?k/kdaMatches:null,deathsPerMatch:kdaMatches?d/kdaMatches:null,
    assistsPerMatch:kdaMatches?a/kdaMatches:null,deathsPer10:deathSeconds?deathCount*600/deathSeconds:null,
    kdaMatches,economyMatches,netWorthPerMin:economySeconds?economySouls*60/economySeconds:null,
    avgDurationSeconds:durationMatches?durationSeconds/durationMatches:null};
}
export function analyzeRecent(raw:unknown){
  const rows=normalizeRows(raw),overall=summarizeRows(rows),byHero=new Map<number,HistoryRow[]>();
  for(const row of rows){if(!byHero.has(row.heroId))byHero.set(row.heroId,[]);byHero.get(row.heroId)!.push(row)}
  const heroes=Array.from(byHero,([heroId,matches])=>({heroId,...summarizeRows(matches)})).sort((a,b)=>b.count-a.count||a.heroId-b.heroId);
  const qualified=heroes.filter(h=>h.known>=MIN_HERO_SAMPLE&&h.winRate!=null);
  const best=qualified.slice().sort((a,b)=>b.winRate!-a.winRate!||b.known-a.known)[0]??null;
  const weakest=qualified.length>=2?qualified.slice().sort((a,b)=>a.winRate!-b.winRate!||b.known-a.known)[0]:null;
  const windowSize=Math.min(7,Math.floor(rows.length/2));
  const recent=windowSize>=5?summarizeRows(rows.slice(0,windowSize)):null;
  const previous=windowSize>=5?summarizeRows(rows.slice(windowSize,windowSize*2)):null;
  const comparisons={
    winRateChange:recent&&previous&&recent.known>=4&&previous.known>=4?recent.winRate!-previous.winRate!:null,
    deathsPer10Change:recent&&previous&&recent.kdaMatches>=4&&previous.kdaMatches>=4&&recent.deathsPer10!=null&&previous.deathsPer10!=null?recent.deathsPer10-previous.deathsPer10:null,
    economyChange:recent&&previous&&recent.economyMatches>=4&&previous.economyMatches>=4&&recent.netWorthPerMin!=null&&previous.netWorthPerMin!=null&&previous.netWorthPerMin>0?(recent.netWorthPerMin/previous.netWorthPerMin-1)*100:null};
  return {rows,overall,heroes,best,weakest,recent,previous,windowSize,comparisons};
}
