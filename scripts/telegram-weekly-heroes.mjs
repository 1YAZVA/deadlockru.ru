#!/usr/bin/env node
import { readFile, writeFile, mkdir, rename } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SITE = "https://deadlockru.ru", DAY = 86400, WEEK = 7 * DAY;
const STATE = path.resolve("data/telegram-weekly-heroes-state.json");
const BOOTSTRAP = path.resolve("data/telegram-weekly-heroes-bootstrap.json");
const DRAFT = path.join(process.env.RUNNER_TEMP || "/tmp", "deadlockru-weekly-heroes.json");
const UA = "DeadlockRU-weekly-statistics/1.0";
const ALIASES = { 2: "Севен", 20: "Айви" };

export function weekWindow(now = new Date()) {
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 1000 - ((now.getUTCDay()+6)%7) * DAY;
  return { from: end - WEEK * 2, start: end - WEEK, end, key: new Date((end-WEEK)*1000).toISOString().slice(0,10) };
}

function validInt(x) { return Number.isSafeInteger(x) && x >= 0; }
function heroName(h) {
  const original = String(h.name ?? "").trim();
  const ru = ALIASES[h.id] || String(h.nameRu ?? "").trim();
  return ru && ru !== original ? ru + " (" + original + ")" : original;
}
function heroSlug(h) { return String(h.name).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"") || `hero-${h.id}`; }

export function reportFromRows(rows, roster, win) {
  if (!Array.isArray(rows) || !Array.isArray(roster) || roster.length < 2) throw Error("Missing match rows or roster");
  const heroes=new Map(roster.map(h=>[h.id,h]));
  if(heroes.size!==roster.length||roster.some(h=>!validInt(h.id)||h.id===0||!(typeof h.name==="string"&&h.name.trim())))throw Error("Invalid hero roster");
  const dates=new Map(), seen=new Set(), totals=new Map([...heroes.keys()].map(id=>[id,[0,0,0,0]]));
  for (const r of rows) {
    // Upstream may round its max timestamp and include following day; exclude strictly.
    if (!r || !validInt(r.bucket)) throw Error("Invalid day bucket");
    if (r.bucket < win.from || r.bucket >= win.end) continue;
    if ((r.bucket-win.from)%DAY!==0 || !heroes.has(r.hero_id) || !validInt(r.wins) || !validInt(r.losses) || !validInt(r.matches) || r.wins+r.losses!==r.matches) throw Error("Unexpected hero or invalid match totals");
    const key=r.bucket+":"+r.hero_id;
    if (seen.has(key)) throw Error("Duplicate hero/day row");
    seen.add(key);dates.set(r.bucket,(dates.get(r.bucket)||0)+1);
    const t=totals.get(r.hero_id), i=r.bucket<win.start?0:2;
    t[i]+=r.wins; t[i+1]+=r.matches;
  }
  for(let d=win.from;d<win.end;d+=DAY) if((dates.get(d)||0)<Math.ceil(heroes.size*0.9)) throw Error("Incomplete daily coverage, not publishing");
  const comparable=[];
  for(const [id,[w1,n1,w2,n2]] of totals){
    // No minimum match-count filter: every hero with both weeks is considered.
    if (!n1 || !n2) continue;
    const h=heroes.get(id), prev=100*w1/n1, current=100*w2/n2;
    comparable.push({id,name:heroName(h),slug:heroSlug(h),prev,current,delta:current-prev,matches:n2});
  }
  if(comparable.length < 2) throw Error("Too few comparable heroes");
  const ranked=[...comparable].sort((a,b)=>b.delta-a.delta||a.id-b.id);
  return {version:1,week:win.key,start:win.start,end:win.end,roster:heroes.size,count:comparable.length,
    rise:ranked[0].delta>0 ? ranked[0] : null,fall:ranked.at(-1).delta<0 ? ranked.at(-1) : null};
}
const escape = s => String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const pct = n => Number(n).toFixed(2).replace(".",",")+"%";
const change = n => (n<0?"−":"+")+Math.abs(n).toFixed(1).replace(".",",")+"%";
const number = n => new Intl.NumberFormat("ru-RU").format(n);
function dateRange(start,end) {
  const a=new Date(start*1000), b=new Date((end-DAY)*1000);
  const fmt=d=>new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",timeZone:"UTC"}).format(d);
  return a.getUTCMonth()===b.getUTCMonth() ? a.getUTCDate()+"–"+fmt(b) : fmt(a)+" – "+fmt(b);
}
function checkReport(r) {
  if(r?.version!==1||!validInt(r.start)||!validInt(r.end)||r.end-r.start!==WEEK||r.week!==new Date(r.start*1000).toISOString().slice(0,10)||
    !validInt(r.roster)||!validInt(r.count)||r.count<2||r.count>r.roster)throw Error("Invalid report");
  for(const [key,direction] of [["rise",1],["fall",-1]]) {
    const h=r[key]; if(h===null)continue;
    if(!h||typeof h.name!=="string"||!h.name.trim()||!/^[a-z0-9-]+$/.test(h.slug)||!validInt(h.id)||!validInt(h.matches)||h.matches<1||
       ![h.prev,h.current,h.delta].every(Number.isFinite)||h.prev<0||h.prev>100||h.current<0||h.current>100||
       Math.abs(h.current-h.prev-h.delta)>1e-8||h.delta*direction<=0)throw Error("Invalid hero stats");
  }
  return r;
}
export function formatPost(report) {
  const r=checkReport(report);
  const block=(hero,pos)=>hero ?
    `${pos?"📈":"📉"} <b>${pos?"Взлёт недели":"Падение недели"} — ${escape(hero.name)}</b>\nВинрейт: ${pct(hero.prev)} → ${pct(hero.current)}\n<b>${change(hero.delta)}</b> • ${number(hero.matches)} матчей\n<a href="${SITE}/heroes/${hero.slug}/">Подробнее о герое</a>`
    : `${pos?"📈":"📉"} <b>${pos?"Взлёт недели":"Падение недели"}</b>\n${pos?"Рост":"Падение"} винрейта не зафиксировано.`;
  const plural = r.roster%100>=11&&r.roster%100<=14?"героев":r.roster%10===1?"герой":r.roster%10>=2&&r.roster%10<=4?"героя":"героев";
  const coverage=r.count===r.roster?`Все ${r.roster} ${plural}, обычные матчи всех рангов.`:`${r.count} из ${r.roster} героев: для остальных пока нет данных обеих недель. Обычные матчи всех рангов.`;
  return {parse_mode:"HTML",link_preview_options:{is_disabled:true},text:`📊 <b>DEADLOCKRU | ГЕРОИ НЕДЕЛИ</b>\n<b>${dateRange(r.start,r.end)}</b>\n\n${block(r.rise,true)}\n\n${block(r.fall,false)}\n\n${coverage}\nРасчёт DeadlockRU по открытой статистике матчей.\n\n<a href="${SITE}/meta/">Актуальная мета Deadlock</a>`};
}

async function json(url) {
  const res=await fetch(url,{headers:{"User-Agent":UA},signal:AbortSignal.timeout(60_000)});
  if(!res.ok)throw Error("Statistics source HTTP "+res.status);
  return res.json();
}
async function collect(win) {
  const roster=(await json(SITE+"/api/heroes.json")).heroes;
  const query=new URLSearchParams({bucket:"start_time_day",game_mode:"normal",match_mode:"ranked,unranked",min_unix_timestamp:String(win.from),max_unix_timestamp:String(win.end-1)});
  const rows=await json("https://api.deadlock-api.com/v1/analytics/hero-stats?"+query);
  return reportFromRows(rows,roster,win);
}
async function loadState() {
  try {
    const value=JSON.parse(await readFile(STATE,"utf8"));
    if(value.version!==1||!value.weeks||typeof value.weeks!=="object"||Array.isArray(value.weeks))throw Error("Invalid weekly state");
    return value;
  } catch(e) { if(e.code==="ENOENT")return {version:1,weeks:{}}; throw e; }
}
async function saveState(state) {
  await mkdir(path.dirname(STATE),{recursive:true});
  await writeFile(STATE+".tmp",JSON.stringify(state,null,2)+"\n","utf8");
  await rename(STATE+".tmp",STATE);
}
const runId=()=>String(process.env.GITHUB_RUN_ID||"")+":"+String(process.env.GITHUB_RUN_ATTEMPT||"");
async function main() {
  const command=process.argv[2]||"preview", mode=process.env.MODE||"preview";
  const win=weekWindow();
  if(command==="preview") {
    const report=await collect(win); console.log(formatPost(report).text); return;
  }
  if(!["bootstrap","weekly"].includes(mode)||!process.env.GITHUB_RUN_ID||!process.env.TG_BOT_TOKEN||!process.env.TG_CHAT_ID) throw Error("Live mode or Telegram settings unavailable");
  if(command==="prepare") {
    const state=await loadState();
    if(state.weeks[win.key]) {console.log("Week already reserved or sent:",win.key);return;}
    const report=mode==="bootstrap"?checkReport(JSON.parse(await readFile(BOOTSTRAP,"utf8"))):await collect(win);
    if(report.week!==win.key||report.start!==win.start||report.end!==win.end)throw Error("Bootstrap/report is not the latest completed week");
    const post=formatPost(report);
    state.weeks[win.key]={status:"reserved",run:runId(),at:new Date().toISOString()};
    await saveState(state);
    await writeFile(DRAFT,JSON.stringify({week:win.key,post,run:runId()}),"utf8");
    console.log("Prepared and reserved",win.key); return;
  }
  if(command!=="send")throw Error("Unknown command");
  let draft;try {draft=JSON.parse(await readFile(DRAFT,"utf8"));}catch(e){if(e.code==="ENOENT"){console.log("No new week to send");return;}throw e;}
  const state=await loadState(),rec=state.weeks[draft.week];
  if(!rec||rec.status!=="reserved"||rec.run!==runId()||draft.run!==runId()) throw Error("Missing or invalid durable reservation");
  // No automatic resend on an uncertain receipt. Reservation is committed before contacting Telegram.
  let status="uncertain",messageId=null;
  try {
    const res=await fetch("https://api.telegram.org/bot"+process.env.TG_BOT_TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:process.env.TG_CHAT_ID,...draft.post}),signal:AbortSignal.timeout(20_000)});
    const body=await res.json().catch(()=>null);
    if(res.ok&&body?.ok===true){status="sent";messageId=body.result?.message_id??null;}
    else if(res.status<500&&body?.ok===false)status="rejected";
  } catch { /* never expose token or request URL in logs */ }
  state.weeks[draft.week]={...rec,status,messageId,finishedAt:new Date().toISOString()};
  await saveState(state);
  console.log("Weekly Telegram delivery:",status, messageId??"");
  if(status!=="sent")process.exitCode=1;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url)main().catch(e=>{console.error("Weekly heroes stopped:",e?.message||"unknown error");process.exitCode=1});
