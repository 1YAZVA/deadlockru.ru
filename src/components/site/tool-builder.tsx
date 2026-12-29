"use client";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Coins, Copy, Search, Target, Trash2, X } from "lucide-react";
import type { HeroRow, ItemRow } from "@/lib/site";
import { SLOT_RU, fmtInt } from "@/lib/site";
import { HeroIcon, ItemIcon, DropdownSelect } from "./shared";
import { affordabilityLevel, calculateBuild, chooseUpgrade, totalCost, type DamageSnapshot, type DamageScenario } from "@/lib/damage-core";

const LIMIT=12;
const SLOT_KEYS=["weapon","spirit","vitality"] as const;
type Build="A"|"B";
type Slot="all" | (typeof SLOT_KEYS)[number];
const num=(n:number|null|undefined,d=1)=>n==null||!Number.isFinite(n)?"—":n.toLocaleString("ru-RU",{maximumFractionDigits:d});
const labelClass="block text-xs text-[var(--muted2)]";
const fieldClass="mt-1 w-full rounded-lg border border-[var(--line)] bg-[var(--panel2)] px-3 py-2 text-sm text-[var(--ink)] outline-none focus:border-[var(--accent)]";
const btnClass="rounded-lg border border-[var(--line)] px-3 py-2 text-xs transition-colors hover:border-[var(--accent)]";
function NumberField({label,value,min,max,step=1,onChange}:{label:string;value:number;min:number;max:number;step?:number;onChange:(n:number)=>void}){
  return <label className={labelClass}>{label}<input className={fieldClass} type="number" min={min} max={max} step={step} value={value}
    onChange={e=>{const n=e.target.valueAsNumber;if(Number.isFinite(n))onChange(Math.max(min,Math.min(max,n)))}} /></label>;
}

export function ToolBuilder({heroes,items}:{heroes:HeroRow[];items:ItemRow[]}){
  const [heroId,setHeroId]=useState<number|null>(null);
  const [active,setActive]=useState<Build>("A");
  const [builds,setBuilds]=useState<Record<Build,string[]>>({A:[],B:[]});
  const [slot,setSlot]=useState<Slot>("all");
  const [q,setQ]=useState("");
  const [showRaw,setShowRaw]=useState(false);
  const [data,setData]=useState<DamageSnapshot|null>(null);
  const [loadError,setLoadError]=useState(false);
  const [boons,setBoons]=useState(0);
  const [bulletResist,setBulletResist]=useState(0);
  const [spiritResist,setSpiritResist]=useState(0);
  const [accuracy,setAccuracy]=useState(100);
  const [targetHealth,setTargetHealth]=useState(1000);
  const [abilityId,setAbilityId]=useState("");
  const [base,setBase]=useState(100);
  const [scale,setScale]=useState(1);
  const [hits,setHits]=useState(1);

  useEffect(()=>{
    const controller=new AbortController();
    fetch("/damage-data.json",{signal:controller.signal}).then(response=>{
      if(!response.ok)throw Error("HTTP "+response.status);return response.json();
    }).then((json:DamageSnapshot)=>{
      if(!json.heroes||!json.items||Object.keys(json.heroes).length<30)throw Error("invalid damage assets");
      setData(json);
    }).catch(()=>{if(!controller.signal.aborted)setLoadError(true)});
    return()=>controller.abort();
  },[]);

  const hero=heroes.find(h=>h.id===heroId)??heroes[0];
  const asset=hero?data?.heroes[hero.id]:undefined;
  const itemById=useMemo(()=>new Map(items.map(item=>[item.id,item])),[items]);
  const catalog=useMemo(()=>{
    const query=q.trim().toLocaleLowerCase("ru-RU");
    return items.filter(i=>(slot==="all"||i.slotType===slot)&&(showRaw||!i.name.startsWith("upgrade_"))
      &&(!query||[i.name,i.nameRu??"",i.className].some(s=>s.toLocaleLowerCase("ru-RU").includes(query))))
      .sort((a,b)=>a.tier-b.tier||a.cost-b.cost||a.name.localeCompare(b.name));
  },[items,q,slot,showRaw]);
  const chosen=useMemo(()=>({A:builds.A.flatMap(id=>itemById.get(id)??[]),B:builds.B.flatMap(id=>itemById.get(id)??[])}),[builds,itemById]);
  const ability=asset?.abilities.find(a=>a.id===abilityId);
  const scenario:DamageScenario={boons,bulletResist,spiritResist,accuracy,targetHealth,
    ability:ability?{base:ability.base,scale:ability.scale,hits}:abilityId==="custom"?{base,scale,hits}:undefined};
  const calcA=asset&&data?calculateBuild(asset,chosen.A,data.items,scenario):null;
  const calcB=asset&&data?calculateBuild(asset,chosen.B,data.items,scenario):null;
  const choose=(item:ItemRow)=>setBuilds(old=>({...old,[active]:chooseUpgrade(old[active],item,itemById,LIMIT)}));
  const remove=(b:Build,id:string)=>setBuilds(old=>({...old,[b]:old[b].filter(x=>x!==id)}));
  const pctDiff=(a:number|null|undefined,b:number|null|undefined)=>{
    if(a==null||b==null||!Number.isFinite(a)||!Number.isFinite(b)||a===0)return "—";
    const diff=(b-a)/Math.abs(a)*100;return (diff>0?"+":"")+num(diff)+"%";
  };
  const rows:{label:string;a:number|null|undefined;b:number|null|undefined;suffix?:string}[]=[
    {label:"Урон выстрела после сопротивления",a:calcA?.shot,b:calcB?.shot},
    {label:"ДПС без перезарядки",a:calcA?.burst,b:calcB?.burst},
    {label:"ДПС с перезарядкой (оценка)",a:calcA?.sustained,b:calcB?.sustained},
    {label:"Время до снятия здоровья (оценка)",a:calcA?.approxTime,b:calcB?.approxTime,suffix:" с"},
    {label:"Выстрелов в секунду",a:calcA?.rate,b:calcB?.rate},
    {label:"Размер магазина",a:calcA?.clip,b:calcB?.clip},
    {label:"Бонус урона оружием",a:calcA?.weaponPower,b:calcB?.weaponPower,suffix:"%"},
    {label:"Спиритическая мощь",a:calcA?.spirit,b:calcB?.spirit},
    ...(abilityId?[{label:"Урон выбранной способности",a:calcA?.ability,b:calcB?.ability}]:[]),
    {label:"Максимум здоровья",a:calcA?.health,b:calcB?.health},
    {label:"Сопр. пулям (расчёт)",a:calcA?.ownBulletResist,b:calcB?.ownBulletResist,suffix:"%"},
    {label:"Сопр. спиритизму (расчёт)",a:calcA?.ownSpiritResist,b:calcB?.ownSpiritResist,suffix:"%"},
    {label:"Стоимость, душ",a:totalCost(chosen.A),b:totalCost(chosen.B)},
  ];
  return <div className="space-y-5">
    <div className="card-dl p-4">
      <div className="flex items-center gap-2"><Target className="h-5 w-5 shrink-0 text-[var(--accent)]" aria-hidden/><h3 className="font-display text-lg font-bold">Калькулятор урона и билдов Deadlock</h3></div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--muted2)]">Соберите два разных билда одного героя: сравните урон по одной цели, ДПС, здоровье, спиритическую мощь и стоимость. Используются игровые параметры оружия, боонов, постоянных бонусов предметов и вложений в категории.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
        <div><div className={labelClass}>Герой</div><DropdownSelect label="Герой" value={hero?.id??0} options={heroes.map(h=>({value:h.id,label:h.nameRu?h.nameRu+" / "+h.name:h.name}))} onChange={id=>{setHeroId(id);setAbilityId("");setBoons(0)}} ariaLabel="Выбор героя" scroll/>
          {hero?<div className="mt-2 flex items-center gap-2"><HeroIcon hero={hero} size={36} rounded={7}/><span className="text-sm font-bold">{hero.nameRu||hero.name}</span></div>:null}</div>
        <NumberField label="Бооны (прибавки уровня)" value={Math.min(boons,asset?.maxBoons??0)} min={0} max={asset?.maxBoons??0} onChange={setBoons}/>
        <NumberField label="Сопротивление цели пулям, %" value={bulletResist} min={-100} max={95} onChange={setBulletResist}/>
        <NumberField label="Сопротивление цели спиритизму, %" value={spiritResist} min={-100} max={95} onChange={setSpiritResist}/>
        <NumberField label="Попадания в тело, %" value={accuracy} min={0} max={100} onChange={setAccuracy}/>
        <NumberField label="Здоровье цели" value={targetHealth} min={1} max={20000} onChange={setTargetHealth}/>
        <label className={labelClass}>Способность (необязательно)<select className={fieldClass} value={abilityId} onChange={e=>setAbilityId(e.target.value)}>
          <option value="">Не учитывать</option>{asset?.abilities.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}<option value="custom">Ручной ввод урона</option></select></label>
        {abilityId?<NumberField label="Число попаданий / тиков" value={hits} min={1} max={100} onChange={setHits}/>:null}
        {abilityId==="custom"?<><NumberField label="Базовый урон способности" value={base} min={0} max={10000} step={0.1} onChange={setBase}/><NumberField label="Урон за 1 ед. спирит. мощи" value={scale} min={0} max={100} step={0.01} onChange={setScale}/></>:null}
      </div>
      {asset?<p className="mt-3 text-xs text-[var(--muted2)]">Оружие без предметов и боонов: {num(asset.weapon.shot,2)} урона/выстрел, {num(asset.weapon.rate,2)} выстр./с, магазин {num(asset.weapon.clip,0)}. {ability?<span>Урон способности: {num(ability.base,2)} + {num(ability.scale,3)} × спирит. мощь за попадание.</span>:null}</p>:
        <p role="status" className="mt-3 text-xs text-[var(--vitality)]">{loadError?"Игровые данные не загрузились. Стоимость и состав доступны, значения урона не выдумываем.":data?"Для этого героя нет проверенных данных оружия.":"Загружаем игровые параметры..."}</p>}
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      {(["A","B"] as const).map(b=>{
        const list=chosen[b],cost=totalCost(list),result=b==="A"?calcA:calcB;
        const level=affordabilityLevel(hero?.levelInfo,cost);
        return <div key={b} className="card-dl min-w-0 p-4" style={{borderTop:"2px solid "+(active===b?"var(--accent)":"var(--line)")}}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" className={btnClass+(active===b?" bg-[var(--accent)] font-bold text-black":"")} aria-pressed={active===b} onClick={()=>setActive(b)}>Билд {b} {active===b?"· редактируется":""}</button>
            <div className="flex items-center gap-2">
              <button type="button" className={btnClass} title={"Копировать в билд "+(b==="A"?"B":"A")} onClick={()=>setBuilds(old=>({...old,[b==="A"?"B":"A"]:[...old[b]]}))}><Copy className="mr-1 inline h-3.5 w-3.5"/>Копия</button>
              <button type="button" className={btnClass} aria-label={"Очистить билд "+b} onClick={()=>setBuilds(old=>({...old,[b]:[]}))}><Trash2 className="h-3.5 w-3.5"/></button>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between text-sm"><span>{list.length}/{LIMIT} предметов</span><strong className="font-display text-[var(--accent)]"><Coins className="mr-1 inline h-4 w-4"/>{fmtInt(cost)} душ</strong></div>
          {level?<div className="mt-1 text-[11px] text-[var(--muted2)]">Порог заработанных душ: уровень {level.level} ({fmtInt(level.souls)}). Это не обещание времени покупки.</div>:null}
          <div className="mt-3 grid min-h-[72px] grid-cols-2 gap-1.5 sm:grid-cols-3">
            {list.map(i=><div key={i.id} className="flex items-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--panel2)] p-1.5">
              <ItemIcon item={i} size={29} rounded={5}/><span className="min-w-0 flex-1 truncate text-[11px] font-semibold" title={i.nameRu||i.name}>{i.nameRu||i.name}</span>
              <button type="button" aria-label={"Убрать "+i.name+" из "+b} onClick={()=>remove(b,i.id)} className="shrink-0 p-1 text-[var(--muted2)] hover:text-[var(--danger)]"><X className="h-3.5 w-3.5"/></button>
            </div>)}
            {!list.length?<p className="col-span-full self-center text-xs text-[var(--muted2)]">Пусто. Нажмите на предмет в каталоге, чтобы добавить в выбранный билд.</p>:null}
          </div>
          {list.filter(x=>x.isActive).length>4?<p className="mt-2 text-xs text-[var(--vitality)]">Более четырёх активных предметов: проверьте игровые ограничения режима.</p>:null}
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {SLOT_KEYS.map(k=><div key={k} className="rounded-lg bg-[var(--panel2)] p-2 text-[10px] text-[var(--muted2)]">
              <strong className="block text-xs" style={{color:SLOT_RU[k].color}}>{fmtInt(list.filter(i=>i.slotType===k).reduce((s,i)=>s+i.cost,0))}</strong>{SLOT_RU[k].label}
              {result?<span className="block">Вложение: +{num(k==="weapon"?result.investWeapon:k==="spirit"?result.investSpirit:result.investVitality,1)}{k==="spirit"?"":"%"}</span>:null}
            </div>)}
          </div>
        </div>;
      })}
    </div>

    <div className="card-dl overflow-hidden p-4">
      <div className="mb-3 flex items-center gap-2"><ArrowLeftRight className="h-4 w-4 text-[var(--accent)]"/><h3 className="font-display font-bold">Сравнение A и B</h3></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[380px] text-left text-sm">
        <thead className="text-xs text-[var(--muted2)]"><tr><th className="py-2">Показатель</th><th className="text-right">Билд A</th><th className="text-right">Билд B</th><th className="text-right">B к A</th></tr></thead>
        <tbody>{rows.map(({label,a,b,suffix})=><tr key={label} className="border-t border-[var(--line)]"><td className="py-2 pr-2 text-xs text-[var(--muted2)]">{label}</td>
          <td className="whitespace-nowrap text-right font-semibold">{num(a,2)}{a!=null?suffix:""}</td><td className="whitespace-nowrap text-right font-semibold">{num(b,2)}{b!=null?suffix:""}</td><td className="whitespace-nowrap text-right text-xs text-[var(--muted2)]">{pctDiff(a,b)}</td>
        </tr>)}</tbody></table>
      </div>
      {calcA&&calcB&&(calcA.unknown.length+calcB.unknown.length>0)?<p className="mt-3 text-xs text-[var(--vitality)]">Некоторые предметы отсутствуют в снимке: их стоимость учтена, но эффекты пропущены. A: {calcA.unknown.length}; B: {calcB.unknown.length}.</p>:null}
      <p className="mt-3 text-xs leading-relaxed text-[var(--muted2)]">Модель для основной атаки по телу в эффективной дальности: без крита, условных срабатываний, альтернативного огня, здоровья щитов, баффов от союзников и специальных механик героя. Урон способности указан до улучшений AP, только для выбранного описанного попадания/тика. Реальный бой и время убийства могут отличаться. Условные бонусы {calcA&&calcB?calcA.conditional.length+" / "+calcB.conditional.length:""} предметов намеренно не прибавлены.</p>
      {data?<p className="mt-2 text-[10px] text-[var(--muted2)]">Источник игровых параметров: <a className="text-[var(--accent)] underline" href="https://api.deadlock-api.com/docs" target="_blank" rel="noreferrer">Deadlock API</a> · снимок {data.generatedAt.slice(0,10)}. Вероятность победы не вычисляется из среднего винрейта предметов.</p>:null}
    </div>

    <div className="card-dl p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="mr-2 font-display font-bold">Каталог → билд {active}</h3>
        <div className="flex flex-wrap gap-1">{(["all",...SLOT_KEYS] as const).map(k=><button type="button" key={k} onClick={()=>setSlot(k)} aria-pressed={slot===k} className={btnClass+(slot===k?" bg-[var(--accent)] font-semibold text-black":"")}>{k==="all"?"Все":SLOT_RU[k].label}</button>)}</div>
        <label className="flex min-w-[150px] flex-1 items-center gap-2 rounded-lg border border-[var(--line)] px-3 py-2"><Search className="h-4 w-4 text-[var(--muted2)]"/>
          <input value={q} onChange={e=>setQ(e.target.value)} placeholder="Название предмета (RU / EN)" aria-label="Поиск предметов" className="w-full bg-transparent text-sm outline-none"/></label>
      </div>
      <label className="mb-3 flex items-center gap-2 text-xs text-[var(--muted2)]"><input type="checkbox" checked={showRaw} onChange={e=>setShowRaw(e.target.checked)}/>Показывать позиции с техническими названиями (включая события)</label>
      <div className="grid max-h-[480px] grid-cols-2 gap-2 overflow-y-auto sm:grid-cols-3 xl:grid-cols-5">
        {catalog.map(item=>{
          const selected=builds[active].includes(item.id);const extra=data?.items[item.className]?.bonus;
          return <button key={item.id} type="button" onClick={()=>choose(item)} aria-pressed={selected}
            className={"item-tile flex min-w-0 items-center gap-2 p-2 text-left "+(selected?"border-[var(--accent)]":"")} title={item.name+" · "+fmtInt(item.cost)+" душ"}>
            <ItemIcon item={item} size={34} rounded={6}/><div className="min-w-0 flex-1">
              <div className="truncate text-[11px] font-semibold">{item.nameRu||item.name}</div>
              {item.nameRu?<div className="truncate text-[10px] text-[var(--muted2)]">{item.name}</div>:null}
              <div className="text-[10px] text-[var(--accent)]">T{item.tier} · {fmtInt(item.cost)}</div>
              {extra&&(extra.weapon||extra.fire||extra.spirit||extra.health)?<div className="truncate text-[10px] text-[var(--muted2)]">{[extra.weapon?"Урон "+num(extra.weapon)+"%":null,extra.fire?"Темп "+num(extra.fire)+"%":null,extra.spirit?"Спирит. "+num(extra.spirit):null,extra.health?"Здоровье "+num(extra.health):null].filter(Boolean).join(" · ")}</div>:null}
            </div>
          </button>;
        })}
        {!catalog.length?<p className="col-span-full p-3 text-sm text-[var(--muted2)]">Предметы не найдены.</p>:null}
      </div>
      <p className="mt-3 text-xs text-[var(--muted2)]">При выборе улучшенного предмета его купленный компонент заменяется, поэтому цена и бонусы не удваиваются. Цены взяты из каталога; лимит {LIMIT} соответствует обычному режиму, разблокировку гибких ячеек не моделируем.</p>
    </div>
  </div>;
}
