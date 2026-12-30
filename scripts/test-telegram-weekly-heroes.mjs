import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { weekWindow, reportFromRows, formatPost } from "./telegram-weekly-heroes.mjs";
const win=weekWindow(new Date("2026-12-30T12:00:00Z"));
const roster=[{id:52,name:"Mirage",nameRu:"Мираж"},{id:2,name:"Seven",nameRu:"Семь"}];
const rows=[];
for(let day=win.from;day<win.end;day+=86400) for(const [id,before,after] of [[52,43,45],[2,56,55]]) {
  const wins=day<win.start?before:after;
  rows.push({hero_id:id,bucket:day,wins,losses:100-wins,matches:100});
}
test("Monday closes previous week, correct Moscow schedule date even at year boundary",()=>{
  assert.equal(win.key,"2026-12-21");
  assert.equal(weekWindow(new Date("2027-01-04T16:00:00Z")).key,"2026-12-28");
});
test("all comparable heroes, correct signs, ignore spillover bucket",()=>{
  const report=reportFromRows([...rows,{hero_id:52,bucket:win.end,wins:999,losses:0,matches:999}],roster,win);
  assert.equal(report.rise.id,52);assert.equal(report.fall.id,2);assert.equal(report.rise.delta,2);assert.equal(report.fall.delta,-1);assert.equal(report.rise.matches,700);
  const post=formatPost(report);assert.match(post.text,/21–27 декабря/);assert.match(post.text,/\+2,0%/);
  assert.doesNotMatch(post.text,/п\. п\.|Deadlock API|в сравнении/);
  assert.ok([...post.text.matchAll(/href="([^"]+)"/g)].every(m=>m[1].startsWith("https://deadlockru.ru/")));
});
test("reject truncated days, duplicate rows and bad totals",()=>{
  assert.throws(()=>reportFromRows(rows.slice(2),roster,win));
  assert.throws(()=>reportFromRows([...rows,rows[0]],roster,win));
  assert.throws(()=>reportFromRows([{...rows[0],wins:999},...rows.slice(1)],roster,win));
});
test("approved first post matches preview exactly",()=>{
  const r=JSON.parse(readFileSync("data/telegram-weekly-heroes-bootstrap.json","utf8")),post=formatPost(r);
  assert.equal(r.count,44);assert.equal(r.rise.id,52);assert.equal(r.fall.id,2);
  assert.match(post.text,/44,14% → 44,93%/);assert.match(post.text,/56,63% → 56,05%/);assert.match(post.text,/\+0,8%/);assert.match(post.text,/−0,6%/);
  assert.equal(r.rise.matches,216410);assert.equal(r.fall.matches,588006);
});
