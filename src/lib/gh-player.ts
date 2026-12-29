"use client";

import { normalizeRank, normalizeRows, normalizeHeroSummaries, analyzeRecent, validAccountId, type HistoryRow, type HeroSummary, type NormalizedRank } from "./player-insights";

const API="https://api.deadlock-api.com/v1";
const STEAM64_BASE=BigInt("76561197960265728");
const MAX_ACCOUNT=BigInt("4294967295");

export type ResolveResponse = {
  accountId?:number;
  profile?:{account_id:number;personaname?:string;realname?:string;avatarfull?:string;profileurl?:string;countrycode?:string;matches_played_last_30d?:number}|null;
  rank?:NormalizedRank|null;
  resolvedBy?:string;error?:string;mode?:"candidates";
  candidates?:{account_id:number;personaname?:string;avatarmedium?:string;matches_played_last_30d?:number}[];
  query?:string;plural?:string;
};
export type StatsResponse={
  accountId:number;
  tiles:{n:string;t:string;s?:string;hot?:boolean;cls?:string}[];
  rankMovement:number[];
  historyRows:HistoryRow[];
  favHeroes:HeroSummary[];
  bestHeroes:HeroSummary[];
  heroesWithStats:number;error?:string;
};
export class PlayerRequestError extends Error {
  constructor(message:string,public status?:number){super(message);this.name="PlayerRequestError"}
}
export async function fetchPlayerJson<T>(url:string,timeoutMs:number,signal?:AbortSignal):Promise<T>{
  if(signal?.aborted)throw new DOMException("Aborted","AbortError");
  const ctrl=new AbortController();
  const abort=()=>ctrl.abort();
  signal?.addEventListener("abort",abort,{once:true});
  const timer=setTimeout(()=>ctrl.abort(),timeoutMs);
  try{
    const response=await fetch(url,{signal:ctrl.signal,cache:"no-store"});
    const json=await response.json().catch(()=>null);
    if(!response.ok||json?.error){
      const message=typeof json?.error==="string"?json.error:response.status===429?"Лимит запросов API — попробуйте позже.":response.status===503?"API перегружен — попробуйте позже.":"API не вернул данные (HTTP "+response.status+").";
      throw new PlayerRequestError(message,response.status);
    }
    if(json==null)throw new PlayerRequestError("API вернул пустой или неверный ответ.");
    return json as T;
  }catch(e){
    if(signal?.aborted)throw new DOMException("Aborted","AbortError");
    if(ctrl.signal.aborted)throw new PlayerRequestError("Сервис не ответил вовремя.");
    if(e instanceof PlayerRequestError)throw e;
    throw new PlayerRequestError("Не удалось подключиться к сервису статистики.");
  }finally{clearTimeout(timer);signal?.removeEventListener("abort",abort)}
}

/** Use the official public API only for a bounded fallback. Never leak player lookups to random CORS proxies. */
export function dlFetch<T>(path:string,signal?:AbortSignal,timeoutMs=14000):Promise<T>{
  return fetchPlayerJson<T>(API+path,timeoutMs,signal);
}
function numberToAccount(raw:string,steam64=false):number|null{
  try {
    let n=BigInt(raw);
    if(steam64)n-=STEAM64_BASE;
    return n>BigInt(0)&&n<=MAX_ACCOUNT?Number(n):null;
  }catch{return null}
}
export function parseSteamInput(raw:string):{accountId?:number;nick?:string;vanity?:boolean}|null{
  const s=raw.trim();
  if(!s||s.length>200)return null;
  let m=s.match(/^STEAM_[01]:([01]):(\d+)$/i);
  if(m){try{const id=BigInt(m[2])*BigInt(2)+BigInt(m[1]);return id>BigInt(0)&&id<=MAX_ACCOUNT?{accountId:Number(id)}:null}catch{return null}}
  m=s.match(/^\[U:1:(\d+)\]$/i);
  if(m){const id=numberToAccount(m[1]);return id==null?null:{accountId:id}}
  if(/^\d+$/.test(s)){
    const id=numberToAccount(s,s.length===17);
    return id==null?null:{accountId:id};
  }
  if(/^(?:https?:\/\/)?(?:www\.)?steamcommunity\.com\//i.test(s)){
    try{
      const url=new URL(/^https?:\/\//i.test(s)?s:"https://"+s);
      if(!["steamcommunity.com","www.steamcommunity.com"].includes(url.hostname.toLowerCase()))return null;
      const parts=url.pathname.split("/").filter(Boolean);
      if(parts[0]==="profiles"&&/^\d+$/.test(parts[1]??"")){const id=numberToAccount(parts[1],parts[1].length===17);return id==null?null:{accountId:id}}
      if(parts[0]==="id"&&parts[1])return {nick:decodeURIComponent(parts[1]),vanity:true};
      return null;
    }catch{return null}
  }
  if(/^https?:\/\//i.test(s)||s.includes("steamcommunity.com/"))return null;
  return {nick:s};
}
function plural(n:number):string {const a=n%100,b=a%10;return a>=11&&a<=19?"игроков":b===1?"игрок":b>=2&&b<=4?"игрока":"игроков"}

export function normalizeResolve(raw:ResolveResponse):ResolveResponse{
  if(!raw||typeof raw!=="object")throw new PlayerRequestError("Сервис вернул неверный профиль.");
  if(raw.mode==="candidates"){
    const seen=new Set<number>();
    const candidates=Array.isArray(raw.candidates)?raw.candidates.filter(c=>{
      if(!c||!validAccountId(c.account_id)||seen.has(c.account_id))return false;
      seen.add(c.account_id); return true;
    }):[];
    return {...raw,candidates,plural:plural(candidates.length)};
  }
  if(!validAccountId(raw.accountId))throw new PlayerRequestError("Сервис не подтвердил Steam ID.");
  return {...raw,profile:raw.profile?.account_id===raw.accountId?raw.profile:null,rank:normalizeRank(raw.rank)};
}

export async function ghResolve(input:string,directId?:number,signal?:AbortSignal):Promise<ResolveResponse>{
  const parsed=parseSteamInput(input);
  const accountId=validAccountId(directId)?directId:parsed?.accountId;
  if(accountId==null){
    if(!parsed?.nick)throw new PlayerRequestError("Введи корректный Steam ID, ссылку на профиль Steam или ник.",400);
    const found=await dlFetch<ResolveResponse["candidates"]>("/players/steam-search?search_query="+encodeURIComponent(parsed.nick)+"&limit=8",signal);
    if(!Array.isArray(found))throw new PlayerRequestError("Поиск вернул неверный формат.");
    // Даже совпадающие имена не гарантируют правильный Steam ID: оставляем выбор игроку.
    return normalizeResolve({mode:"candidates",candidates:found,query:parsed.nick});
  }
  const [profRes,rankRes]=await Promise.allSettled([
    dlFetch<NonNullable<ResolveResponse["profile"]>[]>("/players/steam?account_ids="+accountId,signal),
    dlFetch<unknown>("/players/"+accountId+"/rank",signal)
  ]);
  if(profRes.status==="rejected"&&rankRes.status==="rejected")throw new PlayerRequestError("Профиль и ранг недоступны.");
  const arr=profRes.status==="fulfilled"?profRes.value:null;
  return {accountId,profile:Array.isArray(arr)?arr.find(p=>p?.account_id===accountId)??null:null,
    rank:normalizeRank(rankRes.status==="fulfilled"?rankRes.value:null),resolvedBy:"id"};
}

type RawMatch={account_id?:number;match_id:number;hero_id:number;start_time:number;match_duration_s:number;player_kills:number;player_deaths:number;player_assists:number;player_match_outcome:number;net_worth:number;ranked_delta?:number|null};
type RawHero={account_id?:number;hero_id:number;matches_played:number;wins:number;networth_per_min?:number;time_played?:number};
const finite=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
function duration(seconds:unknown):string{
  if(!finite(seconds)||seconds<=0)return "—";
  const n=Math.floor(seconds);
  return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
}
function convertMatch(m:RawMatch):HistoryRow{
  const kda=[m.player_kills,m.player_deaths,m.player_assists];
  return {matchId:m.match_id,heroId:m.hero_id,startTime:m.start_time,date:finite(m.start_time)&&m.start_time>0?new Date(m.start_time*1000).toLocaleDateString("ru-RU",{day:"numeric",month:"short",year:"numeric"}):"—",
    outcome:m.player_match_outcome===1?"w":m.player_match_outcome===2?"l":"u",kda:kda.every(n=>Number.isSafeInteger(n)&&n>=0)?kda.join("/"):"—",
    souls:finite(m.net_worth)&&m.net_worth>=0?m.net_worth:null,duration:duration(m.match_duration_s),delta:finite(m.ranked_delta)?m.ranked_delta:null};
}
export function normalizeStats(raw:StatsResponse,accountId:number):StatsResponse{
  if(!raw||raw.accountId!==accountId)throw new PlayerRequestError("Статистика пришла для другого Steam ID.");
  const tiles=(Array.isArray(raw.tiles)?raw.tiles:[]).filter(t=>t&&typeof t.n==="string"&&typeof t.t==="string")
    // net_worth is final match net worth, not lifetime souls earned.
    .filter(t=>t.t!=="душ собрано")
    .map(t=>({...t,t:t.t.replace("душ/мин","капитал/мин")}));
  const favHeroes=normalizeHeroSummaries(raw.favHeroes).sort((a,b)=>b.matches-a.matches).slice(0,5);
  const bestHeroes=normalizeHeroSummaries(raw.bestHeroes).filter(h=>h.matches>=5&&h.wr!=null).sort((a,b)=>b.wr!-a.wr!||b.matches-a.matches).slice(0,5);
  return {...raw,tiles,historyRows:normalizeRows(raw.historyRows),favHeroes,bestHeroes,
    rankMovement:Array.isArray(raw.rankMovement)?raw.rankMovement.filter(finite):[],heroesWithStats:finite(raw.heroesWithStats)?raw.heroesWithStats:0};
}

export async function ghStats(accountId:number,signal?:AbortSignal):Promise<StatsResponse>{
  if(!validAccountId(accountId))throw new PlayerRequestError("Некорректный Steam ID",400);
  const [histRes,hsRes]=await Promise.allSettled([
    dlFetch<RawMatch[]>("/players/"+accountId+"/match-history",signal,20000),
    dlFetch<RawHero[]>("/players/hero-stats?account_ids="+accountId,signal,16000)
  ]);
  const hist=histRes.status==="fulfilled"&&Array.isArray(histRes.value)?histRes.value.filter(m=>m&&(m.account_id==null||m.account_id===accountId)):null;
  const hs=hsRes.status==="fulfilled"&&Array.isArray(hsRes.value)?hsRes.value.filter(h=>h&&(h.account_id==null||h.account_id===accountId)):null;
  if(!hist&&!hs)throw new PlayerRequestError("История матчей и статистика героев недоступны. Это не означает, что игрок не играл.");
  const all=normalizeRows((hist??[]).map(convertMatch));
  const recent=all.slice(0,30);
  const summary=analyzeRecent(all);
  const tiles:StatsResponse["tiles"]=[];
  if(all.length){
    tiles.push({n:String(all.length),t:"матчей в выборке API"},{n:summary.overall.winRate!=null?summary.overall.winRate+"%":"—",t:"винрейт",s:"по "+summary.overall.known+" оценённым матчам",hot:true});
  }else if(hs?.length){
    const matches=hs.reduce((a,h)=>a+(Number.isInteger(h.matches_played)&&h.matches_played>0?h.matches_played:0),0);
    tiles.push({n:String(matches),t:"матчей по статистике героев",s:"история матчей недоступна"});
  }
  const heroAgg=hs?.length?normalizeHeroSummaries(hs.map(h=>({heroId:h.hero_id,matches:h.matches_played,wr:finite(h.wins)&&h.matches_played>0?h.wins/h.matches_played*100:null,soulsPerMin:h.networth_per_min}))):
    summary.heroes.map(h=>({heroId:h.heroId,matches:h.known,wr:h.winRate,soulsPerMin:h.netWorthPerMin}));
  let cum=0;
  const rankMovement=all.slice(0,50).reverse().flatMap(m=>m.delta==null?[]:[cum+=m.delta]);
  return normalizeStats({accountId,tiles,historyRows:recent,rankMovement,
    favHeroes:heroAgg.slice().sort((a,b)=>b.matches-a.matches).slice(0,5),
    bestHeroes:heroAgg.filter(h=>h.matches>=5&&h.wr!=null).sort((a,b)=>b.wr!-a.wr!||b.matches-a.matches).slice(0,5),heroesWithStats:heroAgg.length},accountId);
}
