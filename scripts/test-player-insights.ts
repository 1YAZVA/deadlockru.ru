import assert from "node:assert/strict";
import { analyzeRecent, normalizeRank, normalizeRows, validAccountId, parseDuration, type HistoryRow } from "../src/lib/player-insights";
import { parseSteamInput, normalizeResolve, normalizeStats, ghResolve, ghStats } from "../src/lib/gh-player";

// Actual sampled public match values; no invented production data.
const rows:HistoryRow[]=[
  {matchId:162496819,heroId:7,date:"28 дек.",outcome:"l",kda:"6/2/17",souls:46172,duration:"40:38",delta:-350,startTime:1798497802},
  {matchId:162424811,heroId:7,date:"28 дек.",outcome:"w",kda:"12/5/15",souls:52006,duration:"37:59",delta:350,startTime:1798489040},
  {matchId:162176243,heroId:7,date:"28 дек.",outcome:"w",kda:"14/7/18",souls:81983,duration:"60:28",delta:350,startTime:1798444900}
];
const a=analyzeRecent([rows[2],rows[0],rows[1],rows[0]]);
assert.equal(a.rows.length,3);
assert.equal(a.rows[0].matchId,162496819);
assert.equal(a.overall.winRate,66.7);
assert.equal(a.overall.kda,82/14);
assert.equal(a.overall.netWorthPerMin,(46172+52006+81983)*60/(2438+2279+3628));
assert.equal(a.best,null); // fewer than five scored matches
assert.equal(a.recent,null);
assert.deepEqual(normalizeRank({tier:0,rank:6,badge:62,subrank:2}),{tier:6,subrank:2,badge:62});
assert.equal(normalizeRank({badge:0}),null);
assert.equal(normalizeRank({badge:999}),null);
assert.equal(parseDuration("22:60"),null);
assert.equal(validAccountId(4294967296),false);
assert.equal(parseSteamInput("76561198654258733")?.accountId,693993005);
assert.equal(parseSteamInput("[U:1:693993005]")?.accountId,693993005);
assert.equal(parseSteamInput("STEAM_0:1:346996502")?.accountId,693993005);
assert.equal(parseSteamInput("https://steamcommunity.com/profiles/76561197960265727"),null);
assert.equal(parseSteamInput("https://other.invalid/steamcommunity.com/profiles/76561198654258733"),null);
assert.equal(normalizeResolve({accountId:693993005,rank:{tier:0,badge:62,subrank:2}}).rank?.tier,6);
assert.equal(normalizeRows([{...rows[0],outcome:"invalid",duration:"garbage",souls:undefined,kda:"na/0/0"}])[0].souls,null);

// Synthetic unit fixture: compare two equal consecutive windows and preserve unknown outcomes.
const games=Array.from({length:10},(_,i):HistoryRow=>({matchId:100-i,heroId:i<5?2:3,date:"test",outcome:i<5?"w":"l",kda:i<5?"2/1/5":"2/3/5",souls:i<5?14000:10000,duration:"20:00",delta:null}));
const b=analyzeRecent(games);
assert.equal(b.windowSize,5);
assert.equal(b.comparisons.winRateChange,100);
assert.equal(b.comparisons.deathsPer10Change,-1);
assert.ok(Math.abs((b.comparisons.economyChange??0)-40)<1e-8);
assert.equal(b.best?.heroId,2);
assert.equal(b.weakest?.heroId,3);
const c=analyzeRecent([{...games[0],outcome:"u",kda:"—",souls:null},games[1],games[5]]);
assert.equal(c.overall.winRate,50);
assert.equal(c.overall.unknown,1);
assert.equal(c.overall.kdaMatches,2);
const legacy=normalizeStats({accountId:693993005,tiles:[{n:"123",t:"душ собрано"}],rankMovement:[0,1],historyRows:rows,favHeroes:[],bestHeroes:[{heroId:1,matches:1,wr:100,soulsPerMin:100}],heroesWithStats:1},693993005);
assert.equal(legacy.bestHeroes.length,0);
assert.equal(legacy.tiles.length,0);
assert.throws(()=>normalizeStats({...legacy,accountId:4},693993005));

async function testTrustedFallback(){
  const original=globalThis.fetch;
  const calls:string[]=[];
  globalThis.fetch=async (input)=>{
    const url=String(input);calls.push(url);
    assert.ok(url.startsWith("https://api.deadlock-api.com/v1/"));
    const data=url.includes("/rank")?{badge:62,rank:6,subrank:2}:url.includes("/players/steam?")?[{account_id:693993005,personaname:"fixture"}]:
      url.includes("/match-history")?[
        {account_id:693993005,match_id:162496819,hero_id:7,start_time:1798497802,match_duration_s:2438,player_kills:6,player_deaths:2,player_assists:17,player_match_outcome:2,net_worth:46172,ranked_delta:-350}
      ]:url.includes("/hero-stats")?[{account_id:693993005,hero_id:7,matches_played:41,wins:19,networth_per_min:1253.275}]:null;
    return new Response(JSON.stringify(data),{status:200,headers:{"Content-Type":"application/json"}});
  };
  try{
    assert.equal((await ghResolve("",693993005)).rank?.tier,6);
    const stats=await ghStats(693993005);
    assert.equal(stats.historyRows[0].matchId,162496819);
    assert.equal(stats.historyRows[0].duration,"40:38");
    assert.equal(stats.bestHeroes[0].matches,41);
    assert.equal(new Set(calls).size,4);
  }finally{globalThis.fetch=original}
}
testTrustedFallback().then(()=>console.log("player insights: real sample, rank, Steam IDs, unknown outcomes, duplicate protection, comparison, legacy and direct fallback passed"))
  .catch(e=>{console.error(e);process.exitCode=1});
