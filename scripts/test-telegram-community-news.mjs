import assert from "node:assert/strict";
import {parsePcgamer,parseEdlList,parseEdlLead,chooseNews,shortLead,buildPost,stripExternal,similar,editorialDraft,factualTitle} from "./telegram-community-core.mjs";
const now=Date.parse("2026-12-29T00:00:00Z");
const rss='<rss><channel><item><title>Valve Deadlock gets an award</title><link>https://www.pcgamer.com/games/moba/award/</link><pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate><description><![CDATA[The magazine selected Deadlock for an award.]]></description></item><item><title>Deadlock patch notes</title><link>https://www.pcgamer.com/games/moba/patch/</link><pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item><item><title>Leaked Deadlock hero</title><link>https://www.pcgamer.com/games/moba/leak/</link><pubDate>Mon, 28 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>';
const items=parsePcgamer(rss);assert.equal(items.length,1);assert.equal(items[0].lead,"The magazine selected Deadlock for an award.");
const edl='<a href="/news/final-result"><span class="min-w-0 truncate">Team A wins tournament</span><time dateTime="2026-12-28T15:00:00Z">28 DEC</time></a>';
const esports=parseEdlList(edl);assert.equal(esports.length,1);assert.equal(esports[0].title,"Team A wins tournament");
assert.equal(parseEdlLead("<article><p>Team A defeated Team B.</p></article>"),"Team A defeated Team B.");
assert.equal(chooseNews([...items,...esports],{startedAt:"2026-12-29T00:00:00Z",seen:[]},[],now).length,0);
assert.equal(chooseNews([...items,...esports],{startedAt:"2026-12-27T00:00:00Z",seen:[{id:items[0].id,title:items[0].title,at:items[0].at}]},[],now).length,1);
assert.ok(similar("Cloud9 win Polymarket Deadlock Invitational","Polymarket Invitational won by Cloud9"));
assert.equal(shortLead("One sentence. This is a second sentence."),"One sentence.");
assert.equal(shortLead(Array(25).fill("a").join(" ")+"."),"");
const post=buildPost(esports[0],"Команда А выиграла турнир https://edl.gg/news/x","Финал завершён. www.example.com");
assert.equal(post.reply_markup.inline_keyboard[0][0].url,"https://deadlockru.ru/esports/");
assert.ok(!/https?:\/\/|www\.|edl\.gg/i.test(post.text.replace("EDL.GG","")));
assert.ok(post.text.includes("Источник: EDL (киберспорт)"));
assert.equal(buildPost(items[0],"Only English",""),null);
assert.equal(stripExternal("See example.com now"),"See now");
console.log("Telegram community news: source extraction, freshness, deduplication, no outbound links and Russian validation passed.");


assert.deepEqual(editorialDraft({source:"edl",title:"EMD Cup 1: Leviathan win 6th December title amid year-end surge"},"EMD Cup 1 ran from December 14 to 20, with $5,000 on the line for the winner."),{title:"Leviathan победили на EMD Cup 1",lead:"Приз за первое место: $5 000. Турнир проходил 14–20 декабря."});
assert.equal(editorialDraft({source:"edl",title:'Goober: "They all know what I am capable of"'}),false);
