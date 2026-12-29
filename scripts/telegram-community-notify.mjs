#!/usr/bin/env node
import { readFile,writeFile,mkdir,rename } from "node:fs/promises";
import path from "node:path";
import { parsePcgamer,parseEdlList,parseEdlLead,chooseNews,shortLead,buildPost,editorialDraft,factualTitle } from "./telegram-community-core.mjs";
const STATE=path.join(process.cwd(),"data","telegram-community-state.json");
const SITE="https://deadlockru.ru";
const PREVIEW=process.env.DRY_RUN==="1"||process.env.MODE==="preview";
const TOKEN=(process.env.TG_BOT_TOKEN??"").trim(),CHAT=(process.env.TG_CHAT_ID??"").trim();
const NOW=Date.now();
const DAY=new Date(NOW+9*3600000).toISOString().slice(0,10);
const UA="DeadlockRU-NewsReader/1.0";
async function get(url,limit=8000000,timeout=14000){
 const r=await fetch(url,{headers:{"User-Agent":UA},signal:AbortSignal.timeout(timeout)});
 if(!r.ok)throw Error("HTTP "+r.status);
 const length=Number(r.headers.get("content-length")||0);
 if(length>limit)throw Error("Source too large");
 const reader=r.body?.getReader();if(!reader)return "";
 const decoder=new TextDecoder();let result="",size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>limit)throw Error("Source too large");result+=decoder.decode(value,{stream:true})}result+=decoder.decode();return result}
 finally{await reader.cancel().catch(()=>{})}
}
async function loadState(){
 try{const p=JSON.parse(await readFile(STATE,"utf8"));
    if(!Number.isFinite(Date.parse(p.startedAt))||!Array.isArray(p.seen))throw Error("Invalid state");
    return p;
 }catch(e){if(e.code!=="ENOENT")throw Error("News state unreadable; stopped to avoid duplicates");
   return {startedAt:new Date(NOW).toISOString(),seen:[],day:DAY,sentToday:0};
 }
}
async function save(state){
 if(PREVIEW)return;
 await mkdir(path.dirname(STATE),{recursive:true});
 state.seen=state.seen.slice(-1000);
 state.updatedAt=new Date().toISOString();
 const temp=STATE+".tmp";await writeFile(temp,JSON.stringify(state,null,2)+"\n","utf8");
 await rename(temp,STATE);
}
async function sources(){
 const results=await Promise.allSettled([
  get("https://www.pcgamer.com/rss/").then(parsePcgamer),
  get("https://edl.gg/news",1600000).then(parseEdlList)
 ]);
 const found=[];results.forEach((v,i)=>{const label=i===0?"PC Gamer":"EDL.GG";if(v.status==="fulfilled"){console.log(label+": "+v.value.length+" candidates");found.push(...v.value)}else console.warn(label+": "+(v.reason?.message??"unavailable"))});
 return found;
}
async function officialTitles(){
 try{const r=JSON.parse(await get(SITE+"/api/patches.json",1800000,10000));return (r.items??[]).filter(i=>NOW-Date.parse(i.pubDate)<14*86400000).map(i=>i.title??"")}
 catch{return []}
}
async function translate(text){
 if(!text)return "";
 const q=encodeURIComponent(text);
 for(const url of [
  "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ru&dt=t&q="+q,
  "https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=ru&q="+q
 ]){
  try{const d=JSON.parse(await get(url,150000,10000));const t=Array.isArray(d?.[0])?d[0].map(x=>Array.isArray(x)?x[0]:x).join(""):typeof d?.[0]==="string"?d[0]:"";if(/[а-яё]/i.test(t))return t}catch{}
 }
 return "";
}
async function send(post){
 // Never print token or request URL in errors. Do not retry an uncertain send.
 try{const r=await fetch("https://api.telegram.org/bot"+TOKEN+"/sendMessage",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({chat_id:CHAT,...post}),signal:AbortSignal.timeout(18000)});
 const body=await r.json().catch(()=>null);
 if(r.ok&&body?.ok===true)return "sent";
 if(r.status===429||body?.error_code===429)return "rate-limited";
 if(r.status>=500||!body)return "uncertain";
 console.error("Telegram rejected post, code "+(body?.error_code??r.status));
 return "rejected";
 }catch{console.warn("Telegram response uncertain; no automatic retry of this post");return "uncertain"}
}
async function main(){
 if(!PREVIEW&&(!TOKEN||!CHAT)){console.log("Telegram secrets absent; nothing sent");return}
 const state=await loadState();
 if(state.day!==DAY){state.day=DAY;state.sentToday=0}
 if(!Number.isSafeInteger(state.sentToday)||state.sentToday<0)throw Error("Invalid daily counter");
 if(process.env.MODE==="bootstrap"){
   const item=JSON.parse(await readFile(path.join(process.cwd(),"data","telegram-community-bootstrap.json"),"utf8"));
   if(!/^[a-f0-9]{24}$/.test(item.id)||!Number.isFinite(item.at)||item.at>NOW+60000||NOW-item.at>72*3600000)throw Error("Invalid or stale bootstrap post");
   if(state.seen.some(x=>(typeof x==="string"?x:x.id)===item.id)){console.log("First post already handled; skipped");return}
   if(state.sentToday>=3){console.log("Daily limit reached");return}
   const post=buildPost(item,item.titleRu,item.leadRu);if(!post)throw Error("Invalid first post");
   if(PREVIEW){console.log(post.text);return}
   const status=await send(post);
   if(status==="sent"||status==="uncertain"){state.seen.push({id:item.id,title:item.title,at:item.at,source:item.source,status});state.sentToday++;await save(state)}
   console.log("Bootstrap delivery: "+status);if(status!=="sent")process.exitCode=1;return;
 }
 const items=await sources();
 const official=await officialTitles();
 const selected=items.filter(item=>{const draft=editorialDraft(item,"");return draft!==false&&(draft||factualTitle(item))});
 const queue=chooseNews(selected,state,official,NOW,PREVIEW);
 if(!PREVIEW&&state.sentToday>=3){console.log("Daily limit reached");return}
 let sent=0;
 for(const item of queue){
   if(!PREVIEW&&state.sentToday>=3)break;
   let lead=item.lead;
   if(item.source==="edl"){try{lead=parseEdlLead(await get(item.url,1600000,10000))}catch{lead=""}}
   const draft=editorialDraft(item,lead);
   if(draft===false||(!draft&&!factualTitle(item))){console.log("Skipped non-news or unclear headline");continue}
   lead=shortLead(lead);
   const ruTitle=draft?.title??await translate(item.title);
   const ruLead=draft?.lead??(lead?await translate(lead):"");
   const post=buildPost(item,ruTitle,ruLead);
   if(!post){console.warn("Skipped: reliable Russian headline unavailable");continue}
   if(PREVIEW){console.log("\n--- PREVIEW ONLY ---\n"+post.text+"\nButton: "+post.reply_markup.inline_keyboard[0][0].url);continue}
   const status=await send(post);
   if(status==="sent"||status==="uncertain"){
      state.seen.push({id:item.id,title:item.title,at:item.at,source:item.source,status});
      state.sentToday++;await save(state);sent++;
   }
   if(status!=="sent"){console.log("Stopped after "+status);break}
 }
 if(!PREVIEW)await save(state);
 console.log(PREVIEW?"Preview only, no Telegram message or state changes.":"Posts sent or held after uncertain receipt: "+sent);
}
main().catch(e=>{console.error("Community news stopped: "+(e?.message??"unknown error"));process.exitCode=1});
