"use client";

import { useMemo, useRef, useState, useEffect } from "react";
import { ExternalLink, Search, Activity, RefreshCw, ChartNoAxesCombined, Info } from "lucide-react";
import type { HeroRow } from "@/lib/site";
import { fmtInt, viaImgProxy, rankLocalIcon, RANK_NAMES, RANK_ROMAN, RANK_TIER_COLORS, HERO_TYPE_RU, STATIC_MODE, REMOTE_API } from "@/lib/site";
import { HeroIcon, SectionHeader } from "./shared";
import { analyzeRecent, MIN_HERO_SAMPLE, validAccountId, type HeroSummary, type HistoryRow } from "@/lib/player-insights";
import { fetchPlayerJson, ghResolve, ghStats, normalizeResolve, normalizeStats, parseSteamInput, PlayerRequestError, type ResolveResponse, type StatsResponse } from "@/lib/gh-player";

const pct=(n:number|null)=>n==null?"—":n.toLocaleString("ru-RU",{maximumFractionDigits:1})+"%";
const decimal=(n:number|null,digits=1)=>n==null?"—":n.toLocaleString("ru-RU",{maximumFractionDigits:digits,minimumFractionDigits:digits});
const whole=(n:number|null)=>n==null?"—":fmtInt(Math.round(n));
const signed=(n:number,digits=1)=>(n>=0?"+":"")+decimal(n,digits);
const tone=(positive:boolean)=>positive?"text-[var(--ok)]":"text-[var(--danger)]";
const safeText=(e:unknown)=>e instanceof Error?e.message:"Не удалось загрузить данные.";

function playerEndpoint(params:Record<string,string>): string|null {
  const query=new URLSearchParams(params);
  if(!STATIC_MODE)return "/api/player?"+query.toString();
  if(!REMOTE_API)return null;
  try {
    const url=new URL(REMOTE_API);
    url.searchParams.set("path","/api/player");
    query.forEach((value,key)=>url.searchParams.set(key,value));
    return url.toString();
  } catch{return null}
}

async function primaryThenFallback<T>(endpoint:string|null,params: {
  timeout:number; signal:AbortSignal; parse:(raw:T)=>T; fallback:()=>Promise<T>;
}) {
  if(endpoint){
    try{
      const data=params.parse(await fetchPlayerJson<T>(endpoint,params.timeout,params.signal));
      return {data,source:"primary" as const};
    }catch(error){
      if(params.signal.aborted)throw error;
      // Do not bypass rate limiting or an explicitly invalid request with a second route.
      if(error instanceof PlayerRequestError&&(error.status===400||error.status===429))throw error;
      try{return {data:params.parse(await params.fallback()),source:"fallback" as const}}
      catch(fallbackError){
        if(params.signal.aborted)throw fallbackError;
        throw new PlayerRequestError("Основной и резервный источники не смогли предоставить данные. "+safeText(error)+" Попробуйте позже.");
      }
    }
  }
  return {data:params.parse(await params.fallback()),source:"fallback" as const};
}

function Spark({ vals, color }: { vals: number[]; color: string }) {
  if(vals.length<2)return null;
  const w=600,h=76,pad=8, min=Math.min(...vals),max=Math.max(...vals),span=max-min;
  const pts=vals.map((v,i)=>[
    (pad+(i*(w-2*pad))/(vals.length-1)).toFixed(1),
    (h-pad-(span?(v-min)/span:0.5)*(h-2*pad)).toFixed(1)
  ].join(",")).join(" ");
  return <svg className="sp-spark" viewBox={"0 0 "+w+" "+h} preserveAspectRatio="none" role="img" aria-label="График накопленного изменения рангового прогресса"><polyline points={pts} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/></svg>;
}
function Metric({label,value,detail}:{label:string;value:string;detail?:string}){
  return <div className="card-dl p-3 sm:p-4"><div className="text-[11px] leading-tight text-[var(--muted2)]">{label}</div><div className="mt-1 font-display text-xl font-bold text-[var(--ink)]">{value}</div>{detail?<p className="mt-1 text-[10px] leading-snug text-[var(--muted2)]">{detail}</p>:null}</div>
}

export function AccountSection({heroes}:{heroes:HeroRow[]}){
  const [input,setInput]=useState("");
  const [stage,setStage]=useState<"idle"|"resolve"|"stats">("idle");
  const [message,setMessage]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);
  const [candidates,setCandidates]=useState<NonNullable<ResolveResponse["candidates"]>>([]);
  const [resolved,setResolved]=useState<ResolveResponse|null>(null);
  const [stats,setStats]=useState<StatsResponse|null>(null);
  const [source,setSource]=useState<"primary"|"fallback">("primary");
  const [filter,setFilter]=useState<"all"|"w"|"l"|"u">("all");
  const request=useRef<{id:number;controller:AbortController}|null>(null);
  const sequence=useRef(0);

  useEffect(()=>()=>{request.current?.controller.abort();request.current=null},[]);
  const heroMap=useMemo(()=>new Map(heroes.map(h=>[h.id,h])),[heroes]);
  const name=(id:number)=>heroMap.get(id)?.nameRu||heroMap.get(id)?.name||"Герой #"+id;
  const analysis=useMemo(()=>analyzeRecent(stats?.historyRows),[stats]);
  const displayedRows=analysis.rows.filter(m=>filter==="all"||m.outcome===filter);
  const active=(id:number)=>request.current?.id===id&&!request.current.controller.signal.aborted;
  function begin(){
    request.current?.controller.abort();
    const id=++sequence.current,controller=new AbortController();
    request.current={id,controller};
    setError(null);setMessage(null);setFilter("all");
    return {id,signal:controller.signal};
  }

  async function loadStats(accountId:number,id:number,signal:AbortSignal){
    if(!active(id))return;
    setStage("stats");setMessage("Профиль найден. Загружаем историю матчей…");setStats(null);
    try{
      const result=await primaryThenFallback<StatsResponse>(playerEndpoint({phase:"stats",account_id:String(accountId)}),{
        timeout:26000,signal,parse:(data)=>normalizeStats(data,accountId),fallback:()=>ghStats(accountId,signal)
      });
      if(!active(id))return;
      setStats(result.data);setSource(result.source);setMessage(null);
    }catch(e){if(active(id)){setError(safeText(e));setMessage(null)}}
    finally{if(active(id))setStage("idle")}
  }

  async function lookup(raw: string,directId?:number){
    const parsed=parseSteamInput(raw);
    if(!parsed&&!validAccountId(directId)){
      setError("Введи корректный Steam ID, ссылку на профиль Steam или никнейм.");return;
    }
    const accountId=validAccountId(directId)?directId:parsed?.accountId;
    const {id,signal}=begin();
    setStage("resolve");setMessage("Ищем профиль игрока…");setResolved(null);setStats(null);setCandidates([]);
    try{
      const params:Record<string,string>=accountId!=null?{phase:"resolve",account_id:String(accountId)}:{phase:"resolve",input:raw.trim()};
      const result=await primaryThenFallback<ResolveResponse>(playerEndpoint(params),{
        timeout:17000,signal,parse:normalizeResolve,fallback:()=>ghResolve(raw,accountId,signal)
      });
      if(!active(id))return;
      const data=result.data;
      if(data.mode==="candidates"){
        setCandidates(data.candidates??[]);
        setStage("idle");
        if(data.candidates?.length){setMessage("Найдено "+data.candidates.length+". Выбери нужный Steam-аккаунт.")}
        else{setMessage(null);setError("По этому имени ничего не найдено. Попробуйте Steam ID или прямую ссылку на профиль.")}
        return;
      }
      if(!validAccountId(data.accountId)||accountId!=null&&data.accountId!==accountId)throw new PlayerRequestError("Сервис не подтвердил нужный Steam ID.");
      setResolved(data);
      await loadStats(data.accountId,id,signal);
    }catch(e){if(active(id)){setError(safeText(e));setMessage(null);setStage("idle")}}
  }

  function cancel(){
    request.current?.controller.abort();request.current=null;setStage("idle");setMessage(null);
  }
  function retryStats(){
    if(!validAccountId(resolved?.accountId))return;
    const {id,signal}=begin();
    void loadStats(resolved.accountId,id,signal);
  }

  const rank=resolved?.rank??null;
  const rankName=rank?RANK_NAMES[rank.tier]+" "+RANK_ROMAN[rank.subrank-1]:null;
  const rankColor=rank?RANK_TIER_COLORS[rank.tier]??"var(--accent)":"var(--muted2)";
  const profile=resolved?.profile;
  const rankNet=stats?.rankMovement.at(-1)??null;
  const realTiles=(stats?.tiles??[]).filter(t=>/матчей в (?:базе|выборке) API|матчей по статистике героев|^винрейт$|часов в матчах/.test(t.t)).map(t=>({...t,t:t.t.replace("матчей в базе API","матчей в выборке API")}));
  const heroCard=(h:HeroSummary)=>(
    <div className="sp-hero" key={h.heroId}>
      <HeroIcon hero={heroMap.get(h.heroId)??{name:"Герой",iconSmall:"",iconCard:""}} size={40} rounded={9}/>
      <span className="sp-hinfo"><b>{name(h.heroId)}</b><small>{fmtInt(h.matches)} матчей · {whole(h.soulsPerMin)} капитала/мин</small></span>
      <span className="sp-hwr">{pct(h.wr)}<small>винрейт</small></span>
    </div>
  );

  const {overall,recent,previous,comparisons}=analysis;
  return (
    <section className="container-dl py-10">
      <SectionHeader kicker="Персональный разбор" title="Статистика игрока" lead="Найди Steam-профиль, посмотри доступные матчи, настоящий ранг и тенденции своей игры. Данные — публичный Deadlock API; отсутствующие значения не заменяем нулями."/>
      <form className="steam-search" onSubmit={e=>{e.preventDefault();void lookup(input)}}>
        <input value={input} onChange={e=>setInput(e.target.value)}
          placeholder="Никнейм, Steam ID или steamcommunity.com/id/…"
          aria-label="Ник или ссылка на профиль Steam"/>
        <button type="submit" disabled={!input.trim()}><Search className="mr-1 inline h-4 w-4" aria-hidden/>Найти</button>
      </form>
      <div className="steam-hint">
        <span>Поддерживаются SteamID64, SteamID3, STEAM_0:… и прямые ссылки. Совпадающие имена нужно сверять с ID.</span>
        {stage!=="idle"?<button type="button" className="steam-example" onClick={cancel}>Отменить загрузку</button>:null}
      </div>
      {!resolved&&!candidates.length&&stage==="idle"&&!error?(
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {[
            ["Обзор","Ранг, реальные матчи и результаты выборки."],
            ["Динамика","Сравнение с предыдущими собственными играми."],
            ["Герои","Показываем число матчей, а не случайные 100% на одной игре."]
          ].map(([title,desc])=><div key={title} className="card-dl p-4"><ChartNoAxesCombined className="mb-2 h-5 w-5 text-[var(--accent)]" aria-hidden/><h3 className="font-bold">{title}</h3><p className="mt-1 text-xs text-[var(--muted2)]">{desc}</p></div>)}
        </div>
      ):null}
      {message?<div className="steam-msg" role="status">{message}</div>:null}
      {error?<div className="steam-msg err" role="alert">{error}{resolved&&stage==="idle"?<button type="button" onClick={retryStats} className="ml-2 underline">Повторить загрузку матчей</button>:null}</div>:null}
      {candidates.length>0?<div className="steam-cands">
        {candidates.map(c=><button type="button" key={c.account_id} className="steam-cand" onClick={()=>void lookup("",c.account_id)}>
          {c.avatarmedium?<img src={viaImgProxy(c.avatarmedium)} alt="" width={40} height={40} loading="lazy" className="rounded-lg border border-[var(--line)]"/>:<span className="ava-letter">?</span>}
          <span className="sp-hinfo"><b>{c.personaname||"Steam "+c.account_id}</b><small>{typeof c.matches_played_last_30d==="number"?fmtInt(c.matches_played_last_30d)+" матчей за 30 дней":"Нет данных за 30 дней"}</small></span><span className="sp-hwr">ID<small>{c.account_id}</small></span>
        </button>)}
      </div>:null}
      {resolved&&validAccountId(resolved.accountId)?<>
        <div className="sp-head fade-in">
          {profile?.avatarfull?<img className="sp-ava" src={viaImgProxy(profile.avatarfull)} alt="" width={64} height={64}/>:<span className="sp-ava grid place-items-center text-xl text-[var(--muted2)]">?</span>}
          <span className="sp-who">
            <b>{profile?.personaname||"Игрок "+resolved.accountId}</b>
            <span className="sp-sub">Steam ID: {resolved.accountId}{profile? "":" · имя профиля недоступно"}</span>
            <a className="sp-link" href={"https://steamcommunity.com/profiles/"+(BigInt("76561197960265728")+BigInt(resolved.accountId)).toString()} target="_blank" rel="noopener noreferrer">Открыть Steam <ExternalLink className="inline h-3 w-3" aria-hidden/></a>
          </span>
          <span className="sp-rank">
            {rank?<img src={rankLocalIcon(rank.tier)} alt="" width={56} height={56}/>:null}
            <span className="sp-tier">
              {rank?<b style={{color:rankColor}}>{rankName}</b>:<b>Ранг неизвестен</b>}
              <small>{rank?"Значок ранга "+rank.badge:"API не вернул действующий ранг"}</small>
            </span>
          </span>
        </div>
        {stats?<div className="fade-in">
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted2)]">
            <span>Источник: {source==="primary"?"основной сервер сайта":"резервный Deadlock API"} · открытая выборка, не вся история Steam.</span>
            <button type="button" onClick={retryStats} className="rounded-lg border border-[var(--line)] px-3 py-1.5 hover:text-[var(--ink)]"><RefreshCw className="mr-1 inline h-3.5 w-3.5" aria-hidden/>Обновить</button>
          </div>
          {realTiles.length?<div className="sp-tiles">{realTiles.map((t,i)=><div key={i+"-"+t.t} className="sp-tile"><div className="n">{t.n}</div><div className="t">{t.t}</div>{t.s?<div className="s">{t.s}</div>:null}</div>)}</div>:null}
          <section aria-label="Анализ последних матчей" className="sp-block">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
              <div><h3 className="!mb-1">Анализ последних матчей</h3><p className="text-xs text-[var(--muted2)]">{overall.count?overall.count+" доступных игр · "+overall.known+" с известным исходом · "+overall.unknown+" без оценённого исхода":"Пока нет доступной индивидуальной истории."}</p></div>
              <Activity className="h-5 w-5 text-[var(--accent)]" aria-hidden/>
            </div>
            {overall.count?<>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Metric label="Винрейт выборки" value={pct(overall.winRate)} detail={overall.wins+" побед · "+overall.losses+" поражений"}/>
                <Metric label="KDA" value={decimal(overall.kda,2)} detail={"По "+overall.kdaMatches+" матчам · (К+А)/макс(1,С)"}/>
                <Metric label="Капитал / мин" value={whole(overall.netWorthPerMin)} detail={"По "+overall.economyMatches+" матчам · итоговый капитал / игровое время"}/>
                <Metric label="Смертей за 10 мин" value={decimal(overall.deathsPer10)} detail="С учётом длительности игр"/>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <Metric label="Убийств / игру" value={decimal(overall.killsPerMatch)}/>
                <Metric label="Смертей / игру" value={decimal(overall.deathsPerMatch)}/>
                <Metric label="Ассистов / игру" value={decimal(overall.assistsPerMatch)}/>
              </div>
              {recent&&previous?(
                <div className="mt-4 card-dl p-4">
                  <h4 className="font-bold">Сравнение двух периодов</h4>
                  <p className="mt-1 text-xs text-[var(--muted2)]">Последние {analysis.windowSize} матчей против предыдущих {analysis.windowSize}. Это твои собственные показатели, не сравнение с другими игроками.</p>
                  <div className="mt-3 divide-y divide-[var(--line)] text-xs sm:text-sm">
                    {[
                      {label:"Винрейт",cur:pct(recent.winRate),old:pct(previous.winRate),change:comparisons.winRateChange,suffix:" п.п.",good:(x:number)=>x>=0},
                      {label:"Смертей / 10 мин",cur:decimal(recent.deathsPer10),old:decimal(previous.deathsPer10),change:comparisons.deathsPer10Change,suffix:"",good:(x:number)=>x<=0},
                      {label:"Капитал / мин",cur:whole(recent.netWorthPerMin),old:whole(previous.netWorthPerMin),change:comparisons.economyChange,suffix:"%",good:(x:number)=>x>=0}
                    ].map(r=><div key={r.label} className="grid grid-cols-3 gap-2 py-2"><span className="text-[var(--muted2)]">{r.label}</span><b>{r.cur} <small className="font-normal text-[var(--muted2)]">/ {r.old}</small></b><span className={r.change==null?"text-[var(--muted2)] text-right":tone(r.good(r.change))+" text-right font-bold"}>{r.change==null?"мало данных":signed(r.change)+r.suffix}</span></div>)}
                  </div>
                </div>
              ):<p className="mt-3 text-xs text-[var(--muted2)]">Для сравнения динамики нужно не менее 10 доступных матчей.</p>}
              <div className="mt-4 card-dl p-4">
                <h4 className="font-bold">Что проверить в следующей игре</h4>
                <ul className="mt-2 grid gap-2 text-sm leading-relaxed">
                  {analysis.best?<li><span className="font-semibold text-[var(--ok)]">{name(analysis.best.heroId)}: {pct(analysis.best.winRate)}</span> за {analysis.best.known} оценённых матчей. Пересмотри удачные игры на герое, чтобы закрепить рабочие решения.</li>:null}
                  {analysis.weakest&&analysis.best&&analysis.weakest.heroId!==analysis.best.heroId&&analysis.weakest.winRate!==analysis.best.winRate?<li><span className="font-semibold text-[var(--danger)]">{name(analysis.weakest.heroId)}: {pct(analysis.weakest.winRate)}</span> за {analysis.weakest.known} игр. Проверь сложные матчи: позиции в боях, смерти и моменты потери темпа.</li>:null}
                  {comparisons.deathsPer10Change!=null&&comparisons.deathsPer10Change>=0.3?<li>Частота смертей выросла на {decimal(comparisons.deathsPer10Change)} за 10 минут. Посмотри повторы погибших боёв: где можно было отступить или дождаться команды.</li>:null}
                  {comparisons.economyChange!=null&&comparisons.economyChange<=-10?<li>Капитал в минуту снизился на {decimal(Math.abs(comparisons.economyChange),0)}%. Сравни свой темп фарма, маршруты и время без активности; выборка может включать разные режимы.</li>:null}
                  {comparisons.deathsPer10Change!=null&&comparisons.deathsPer10Change<=-0.3?<li>Частота смертей уменьшилась на {decimal(Math.abs(comparisons.deathsPer10Change))} за 10 минут — это хороший повод отметить удачные решения в последних матчах.</li>:null}
                  {comparisons.economyChange!=null&&comparisons.economyChange>=10?<li>Капитал в минуту вырос на {decimal(comparisons.economyChange,0)}%. Сопоставь удачные маршруты фарма с предыдущими играми.</li>:null}
                  {!analysis.best&&comparisons.deathsPer10Change==null&&comparisons.economyChange==null?<li className="text-[var(--muted2)]">Пока мало сопоставимых игр для уверенных персональных выводов. Не будем выдавать случайные результаты за рекомендации.</li>:null}
                </ul>
                <p className="mt-3 flex gap-2 text-xs leading-relaxed text-[var(--muted2)]"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden/>Сравнение наблюдательное: режимы, герои и соперники могут различаться. API профиля не отдаёт покупки и последовательность предметов, поэтому не утверждаем, что конкретный билд вызвал поражение.</p>
              </div>
            </>:<div className="card-dl p-4 text-sm text-[var(--muted2)]">Записей нет или история пока недоступна. Попробуй обновить статистику позже. Отсутствие данных не означает, что игрок не играл.</div>}
          </section>
          {stats.rankMovement.length>1?<div className="sp-block"><h3>Изменение рангового прогресса</h3><p className="mb-2 text-xs text-[var(--muted2)]">Сумма доступных изменений прогресса за {stats.rankMovement.length} записей, не абсолютный MMR · {rankNet!=null?signed(rankNet,0):"—"}</p><Spark vals={stats.rankMovement} color={rankColor}/></div>:null}
          {stats.favHeroes.length>0||stats.bestHeroes.length>0?<div className="sp-block sp-heroes">
            <div><h3>Чаще всего играет</h3>{stats.favHeroes.length?<div className="grid gap-2">{stats.favHeroes.map(heroCard)}</div>:<p className="text-sm text-[var(--muted2)]">Нет данных.</p>}</div>
            <div><h3>Лучшие по винрейту · от {MIN_HERO_SAMPLE} матчей</h3>{stats.bestHeroes.length?<div className="grid gap-2">{stats.bestHeroes.map(heroCard)}</div>:<p className="text-sm text-[var(--muted2)]">Нет героев с достаточной выборкой.</p>}</div>
          </div>:null}
          {analysis.rows.length?<div className="sp-block">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="!mb-0">История · {analysis.rows.length} матчей</h3>
              <div className="flex flex-wrap gap-1" role="group" aria-label="Фильтр истории матчей">
                {([["all","Все"],["w","Победы"],["l","Поражения"],["u","Без исхода"]] as const).map(([v,label])=><button type="button" key={v} onClick={()=>setFilter(v)} aria-pressed={filter===v} className={"rounded-md border px-2.5 py-1 text-xs "+(filter===v?"border-[var(--accent)] text-[var(--accent)]":"border-[var(--line)] text-[var(--muted2)]")}>{label}</button>)}
              </div>
            </div>
            <div className="sp-hist">
              {displayedRows.length?displayedRows.map((m:HistoryRow)=>{
                const hr=heroMap.get(m.heroId);
                return <div key={m.matchId} className={"sp-match "+m.outcome}>
                  <HeroIcon hero={hr??{name:"Герой",iconSmall:"",iconCard:""}} size={34} rounded={8}/>
                  <span className="sp-mhero"><b>{name(m.heroId)}</b><small>{m.date} · {m.outcome==="w"?"Победа":m.outcome==="l"?"Поражение":"Исход неизвестен"}{hr?" · "+(HERO_TYPE_RU[hr.heroType]?.label??""):""}</small></span>
                  <span className="sp-mkda"><b>{m.kda}</b> К/С/А</span>
                  <span className="sp-msouls" title="Итоговый капитал"><i className="soul-dot"/>{whole(m.souls)}</span>
                  <span className="sp-mdur">{m.duration}</span>
                  {m.delta!=null?<span className={"sp-mdelta "+(m.delta>=0?"up":"down")} title="Изменение рангового прогресса">{m.delta>=0?"+":""}{m.delta}</span>:null}
                </div>
              }):<p className="p-3 text-sm text-[var(--muted2)]">В доступной выборке нет матчей с этим фильтром.</p>}
            </div>
            <p className="mt-3 text-xs text-[var(--muted2)]">Данные: <a className="underline" href="https://deadlock-api.com/" target="_blank" rel="noopener noreferrer">Deadlock API</a>. Исходы неизвестных матчей не включаются в винрейт; это доступная выборка, а не вся карьера.</p>
          </div>:null}
        </div>:null}
      </>:null}
    </section>
  );
}
