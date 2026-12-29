import { createHash } from "node:crypto";

export const SITE = "https://deadlockru.ru";
export const SOURCES = {pcgamer:"PC Gamer",edl:"EDL (киберспорт)"};
export const AGE_MS = 72 * 3600000;
const entityMap={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
export function plain(input=""){
  return String(input).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<script\b[\s\S]*?<\/script>/gi," ")
    .replace(/<style\b[\s\S]*?<\/style>/gi," ").replace(/<[^>]+>/g," ")
    .replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,e)=>{
      if(e[0]==="#"){try{return String.fromCodePoint(e[1].toLowerCase()==="x"?parseInt(e.slice(2),16):parseInt(e.slice(1),10))}catch{return " "}}
      return entityMap[e.toLowerCase()]??" ";
    }).replace(/\s+/g," ").trim();
}
function xmlField(item,tag){return item.match(new RegExp("<"+tag+"\\b[^>]*>([\\s\\S]*?)<\\/"+tag+">","i"))?.[1]??""}
function date(value){const d=Date.parse(value);return Number.isFinite(d)?d:null}
function canonical(value,source){
  try{const u=new URL(value);const host=source==="pcgamer"?"www.pcgamer.com":"edl.gg";
    if(u.protocol!=="https:"||!(u.hostname===host||source==="pcgamer"&&u.hostname==="pcgamer.com")||u.username||u.password)return null;
    u.hostname=host;u.search="";u.hash="";return u.href.replace(/\/$/,"");
  }catch{return null}
}
function record(source,url,title,published,lead=""){
  const link=canonical(url,source);const at=date(published);
  if(!link||!title||at==null)return null;
  return {id:createHash("sha256").update(link).digest("hex").slice(0,24),source,url:link,title:plain(title),at,lead:plain(lead)};
}
const rumour=/\b(leak(?:s|ed|ing)?|rumou?rs?|datamin(?:e|ed|ing)|unconfirmed|allegedly|might be coming)\b/i;
const patch=/\b(patch notes|hotfix|patch roundup|update notes|broker returns|broker arrives|christmas update|winter event)\b/i;
export function parsePcgamer(xml){
  const found=[];for(const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){
    const row=m[1],title=plain(xmlField(row,"title"));
    if(!/\bdeadlock\b/i.test(title)||rumour.test(title)||patch.test(title))continue;
    const link=plain(xmlField(row,"link")), lead=plain(xmlField(row,"description"));
    if(!/\/games\/moba\/|\/games\/deadlock\//i.test(link)&&!/\b(valve|moba)\b/i.test(title+" "+lead))continue;
    const item=record("pcgamer",link,title,plain(xmlField(row,"pubDate")),lead); if(item)found.push(item);
  }return found;
}
export function parseEdlList(html){
  const found=[];for(const m of html.matchAll(/<a\b[^>]*href=["'](\/news\/[a-z0-9-]+)["'][^>]*>([\s\S]*?)<\/a>/gi)){
    const block=m[2],t=block.match(/<time\b[^>]*datetime=["']([^"']+)["']/i)?.[1];
    if(!t)continue;
    const title=block.match(/<span\b[^>]*class=["'][^"']*(?:truncate|news-row)[^"']*["'][^>]*>([\s\S]*?)<\/span>/i)?.[1]??"";
    if(!title||rumour.test(title))continue;
    const item=record("edl","https://edl.gg"+m[1],title,t);if(item)found.push(item);
  }return [...new Map(found.map(x=>[x.id,x])).values()];
}
export function parseEdlLead(html){const article=html.match(/<article\b[\s\S]*?<\/article>/i)?.[0]??"";return plain(article.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]??"")}
export function stripExternal(text){
  return plain(text).replace(/(?:https?:\/\/|www\.|t\.me\/|@[a-z0-9_]{3,})[^\s]+/gi,"")
    .replace(/\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|gg|ru|co|tv|me|news|wiki)\b/gi,"")
    .replace(/\s+/g," ").trim();
}
const tokens=s=>new Set(plain(s).toLowerCase().replace(/[^a-zа-яё\d]+/gi," ").split(" ").filter(t=>t.length>=4&&!["deadlock","valve","game","games","новости","игроков","игры","новый","новая"].includes(t)));
export function similar(a,b){
  const x=tokens(a), y=tokens(b), overlap=[...x].filter(k=>y.has(k)).length;
  return overlap>=3&&overlap/Math.max(1,Math.min(x.size,y.size))>=0.6;
}
export function chooseNews(items,state,official=[],now=Date.now(),preview=false){
  const seen=new Set((state.seen??[]).map(x=>typeof x==="string"?x:x.id));
  const recent=(state.seen??[]).filter(x=>typeof x==="object"&&now-x.at<30*86400000);
  const out=[]; const dedup=[];
  for(const item of [...items].sort((a,b)=>a.at-b.at)){
    if(seen.has(item.id)||!item.title||rumour.test(item.title)||patch.test(item.title)||item.at>now+5*60000||now-item.at>(preview?14*86400000:AGE_MS))continue;
    if(!preview&&item.at<=Date.parse(state.startedAt))continue;
    if(recent.some(x=>x.title&&similar(x.title,item.title))||official.some(t=>similar(t,item.title))||dedup.some(t=>similar(t,item.title)))continue;
    dedup.push(item.title);out.push(item);
  }
  return preview?out.slice(-3):out.slice(0,2);
}
export function shortLead(lead){
  // Take only a complete concise factual sentence, never the whole article.
  const text=stripExternal(lead);
  const sentence=text.match(/^[^.!?]+[.!?](?=\s|$)/)?.[0]??text;
  if(sentence.split(/\s+/).length>20||sentence.length>180||/["“”]|^(subscribe|advertisement|read more|sign up)/i.test(sentence))return "";
  return sentence;
}
export function buildPost(item,title,lead){
  title=stripExternal(title);lead=stripExternal(lead);
  const source=SOURCES[item.source];if(!source||!title||!/[а-яё]/i.test(title))return null;
  const heading=(item.source==="edl"?"🎮 ":"📰 ")+title;
  const body=lead&&/[а-яё]/i.test(lead)&&!similar(lead,title)?heading+"\n\n"+lead:heading;
  const text=body+"\n\nИсточник: "+source;
  const href=item.source==="edl"?SITE+"/esports/":SITE+"/";
  return {text:text.slice(0,850),reply_markup:{inline_keyboard:[[{text:"DeadlockRU",url:href}]]},link_preview_options:{is_disabled:true}};
}


export function editorialDraft(item,rawLead=""){
  const title=stripExternal(item.title),lead=stripExternal(rawLead);
  if(item.source==="edl"){
    // Use event and winner names from result headlines, avoiding mistranslation of proper names and ordinals.
    const result=title.match(/^([^:]{3,80}):\s+(.{2,55}?)\s+(?:wins?|won|sweeps?|swept|takes?|claims?|clinch(?:es|ed)|secures?|coast(?:s)?\s+to)\b/i);
    if(result){
      const tournament=result[1].trim(),winner=result[2].trim();
      const prize=lead.match(/\$([0-9][0-9,]*)\s+(?:on the line for the winner|for the winner|for first place)/i);
      const pool=lead.match(/\$([0-9][0-9,]*)\s+prize pool/i);
      const dates=lead.match(/ran from ([A-Za-z]+) (\d{1,2}) to (\d{1,2})/i);
      const parts=[];
      if(prize)parts.push("Приз за первое место: $"+prize[1].replace(/,/g," ")+".");
      else if(pool)parts.push("Призовой фонд: $"+pool[1].replace(/,/g," ")+".");
      const months={january:"января",february:"февраля",march:"марта",april:"апреля",may:"мая",june:"июня",july:"июля",august:"августа",september:"сентября",october:"октября",november:"ноября",december:"декабря"};
      if(dates&&months[dates[1].toLowerCase()])parts.push("Турнир проходил "+dates[2]+"–"+dates[3]+" "+months[dates[1].toLowerCase()]+".");
      return {title:winner+" победили на "+tournament,lead:parts.join(" ")||"Опубликованы результаты турнира."};
    }
    const announced=title.match(/^(.{2,35}?)\s+announces?\s+(\d+)\s+Deadlock tournaments?\s+for\s+(\d{4})/i);
    if(announced)return {title:announced[1]+" анонсировали "+announced[2]+" турниров по Deadlock на "+announced[3]+" год",lead:""};
    if(/interview|["“”]|capable of|I think/i.test(title)||/^.{1,30}:\s*["“]/.test(title))return false;
  }
  if(item.source==="pcgamer"&&/\b(\d{4}) was the year of Deadlock\b/i.test(title)){
    const year=title.match(/\b(\d{4}) was the year of Deadlock\b/i)[1];
    return {title:"PC Gamer подвёл итоги "+year+" года для Deadlock",lead:"Редакция посвятила отдельный материал развитию игры Valve и её сообществу."};
  }
  // Reject subjective/low-information pieces rather than translating clickbait verbatim.
  if(/\b(my top|i think|why i|how i|best games i played|opinion|interview)\b/i.test(title))return false;
  return null; // use translation only for clear factual news, further filtered below
}
export function factualTitle(item){
  return /\b(announc(?:e|es|ed|ement)|confirm(?:s|ed)?|launch(?:es|ed)?|release(?:s|d)?|wins?|won|tournament|award|record|developer(?:s)? (?:say|says|said)|valve (?:say|says|said|adds|added|reveals|revealed))\b/i.test(item.title);
}
