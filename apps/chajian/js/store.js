/* 茶间三消本机存储。当前键 chajian.v8（v1.1 起，数据结构 version 8）。
   迁移顺序：chajian.v8 → chajian.v7 → chajian.v6（v0.5.2）→ chajian.v5（v0.5.0/0.5.1 候选版）→ chajian.v4 → chajian.v1 / chajian.a.v1。
   旧键只读取、从不改写或删除；恢复不了的存档原样留存在 held，旧键里的原件也不动。
   导入备份前、重置进度前，会把当时的完整数据另存进 chajian.v8.before-import / chajian.v8.before-reset。 */
(function(root){'use strict';
const KEY='chajian.v8',DATA_VERSION=8,VERSION='1.1.0',RULES=3,LOG_CAP=1500,HELD_CAP=3,LEVEL_KEYS=['chajian.v7','chajian.v6','chajian.v5'],OLD_KEYS=['chajian.v4','chajian.v1','chajian.a.v1'];
const KEY_BEFORE_IMPORT='chajian.v8.before-import',KEY_BEFORE_RESET='chajian.v8.before-reset';
const okInt=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max,isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),isDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s),isIso=s=>s===null||(typeof s==='string'&&s.length<40&&!isNaN(Date.parse(s)));
const SETTINGS=['sound','vibrate','reduceMotion'],FLAGS=['ruleSeen','leafSeen','roomSeen','basicsSeen','matchSeen','teaSeen','dailySeen'];
function base(){return{version:DATA_VERSION,rules:RULES,sound:true,vibrate:false,reduceMotion:false,ruleSeen:false,leafSeen:false,roomSeen:false,basicsSeen:false,matchSeen:false,teaSeen:false,dailySeen:false,
 classic:{easyDone:false,wins:0,best:0,legacyWins:0,legacyBest:0},
 levels:{},unlocked:1,unlockReason:'new',daily:{days:{}},album:{},achievements:{},history:[],save:null,held:[],logs:[],migratedFrom:null,resetAt:null};}
function readJSON(storage,key){try{return{value:JSON.parse(storage.getItem(key)||'null'),error:false};}catch(e){return{value:null,error:true};}}
function cleanLogs(list){return Array.isArray(list)?list.filter(x=>isObj(x)&&typeof x.event==='string'&&typeof x.at==='string').slice(-LOG_CAP):[];}
function levelCount(C){return C.LEVELS.length;}
function hold(data,from,raw,reason){data.held.push({from,reason,at:new Date().toISOString(),raw});if(data.held.length>HELD_CAP)data.held.splice(0,data.held.length-HELD_CAP);}
function cleanHeld(list){return Array.isArray(list)?list.filter(x=>isObj(x)&&typeof x.from==='string').slice(-HELD_CAP):[];}
function normalizeUnlock(data,C){const n=levelCount(C);let maxClear=0;for(let i=1;i<=n;i++)if(data.levels[i]&&data.levels[i].wins>0)maxClear=i;data.unlocked=Math.min(n,Math.max(data.unlocked,maxClear+1,1));}
function cleanStamp(x){return isObj(x)&&isIso(x.at===undefined?null:x.at)?{at:x.at===undefined?null:x.at,legacy:!!x.legacy}:null;}
/* 把 v0.4（规则2）或更早的扁平格式转成当前结构 */
function fromLegacy(raw,C,fromV1){const data=base();const src=fromV1?Object.assign({},raw,{ruleSeen:false,wins:0,best:0,legacyWins:raw.wins||0,legacyBest:raw.best||0}):raw;
 for(const k of ['sound','vibrate','ruleSeen'])if(typeof src[k]==='boolean')data[k]=src[k];
 if(typeof src.easyDone==='boolean')data.classic.easyDone=src.easyDone;
 for(const k of ['wins','legacyWins'])if(okInt(src[k],0,1e9))data.classic[k]=src[k];
 for(const k of ['best','legacyBest'])if(Number.isFinite(src[k])&&src[k]>=0&&src[k]<=100)data.classic[k]=src[k];
 let error=false,heldNew=0;data.save=src.save?C.hydrate(src.save):null;if(src.save&&!data.save){error=true;hold(data,'legacy',src.save,'unrecoverable');heldNew++;}
 data.logs=cleanLogs(src.logs);
 if(data.classic.wins>0||data.classic.legacyWins>0){data.unlocked=Math.min(3,levelCount(C));data.unlockReason='classic';}
 return{data,error,heldNew};}
/* 12关结构（v5 / v6 / v7 共用字段；v7 另有每日、图鉴、成就、最近对局、茶单徽章）。
   strict=true 用于导入备份：发现不合法即报错，由调用方整体拒绝。 */
function sanitize(raw,C,from,strict=false){const data=base();let error=null,heldNew=0;const bad=m=>{if(!error)error=m;};
 for(const k of [...SETTINGS,...FLAGS])if(typeof raw[k]==='boolean')data[k]=raw[k];
 const c=isObj(raw.classic)?raw.classic:{};if(typeof c.easyDone==='boolean')data.classic.easyDone=c.easyDone;for(const k of ['wins','legacyWins'])if(okInt(c[k],0,1e9))data.classic[k]=c[k];for(const k of ['best','legacyBest'])if(Number.isFinite(c[k])&&c[k]>=0&&c[k]<=100)data.classic[k]=c[k];
 if(raw.levels!==undefined&&!isObj(raw.levels))bad('关卡成绩');
 if(isObj(raw.levels))for(let i=1;i<=levelCount(C);i++){const r=raw.levels[i];if(r===undefined)continue;if(!isObj(r)||!okInt(r.best===undefined?0:r.best,0,3)||!okInt(r.wins===undefined?0:r.wins,0,1e9)||!okInt(r.plays===undefined?0:r.plays,0,1e9)){bad('关卡成绩');continue;}data.levels[i]={best:r.best||0,wins:r.wins||0,plays:r.plays||0};if(r.teaBadge===true&&i>=(C.TASK_FROM||5))data.levels[i].teaBadge=true;}
 if(okInt(raw.unlocked,1,levelCount(C)))data.unlocked=raw.unlocked;else if(raw.unlocked!==undefined)bad('解锁进度');if(typeof raw.unlockReason==='string')data.unlockReason=raw.unlockReason.slice(0,20);
 if(isObj(raw.daily)&&isObj(raw.daily.days)){for(const [k,r] of Object.entries(raw.daily.days)){const di=C.dailyFor?C.dailyFor(k):null;if(!isDate(k)||!isObj(r)||!okInt(r.seed,0,4294967295)||![0,1,2].includes(r.layoutId)||(C.dailyFor&&(!di||di.seed!==r.seed||di.layoutId!==r.layoutId))||!okInt(r.attempts,0,1e9)||!okInt(r.wins,0,1e9)||!okInt(r.bestPct,0,100)||!okInt(r.bestLeaves,0,3)){bad('每日记录');continue;}data.daily.days[k]={date:k,seed:r.seed,layoutId:r.layoutId,attempts:r.attempts,wins:r.wins,bestPct:r.bestPct,bestLeaves:r.bestLeaves,lastAt:isIso(r.lastAt===undefined?null:r.lastAt)?(r.lastAt===undefined?null:r.lastAt):null};}
  const keys=Object.keys(data.daily.days).sort();while(keys.length>90)delete data.daily.days[keys.shift()];}
 if(isObj(raw.album))for(const t of Object.keys(C.THEMES).filter(t=>t!=='tea')){if(raw.album[t]===undefined)continue;const s=cleanStamp(raw.album[t]);if(s)data.album[t]=s;else bad('图鉴');}
 if(isObj(raw.achievements))for(const [k,v] of Object.entries(raw.achievements)){const s=cleanStamp(v);if(s&&k.length<30)data.achievements[k]=s;else bad('成就');}
 if(Array.isArray(raw.history))data.history=raw.history.filter(h=>isObj(h)&&['level','daily','classic'].includes(h.mode)&&['won','failed'].includes(h.outcome)&&okInt(h.pct,0,100)).slice(-60).map(h=>({rid:String(h.rid||'').slice(0,40),at:isIso(h.at)?h.at:null,mode:h.mode,level:okInt(h.level,1,levelCount(C))?h.level:null,date:isDate(h.date)?h.date:null,outcome:h.outcome,pct:h.pct,tools:okInt(h.tools,0,3)?h.tools:0,peak:okInt(h.peak,0,7)?h.peak:0,leaves:okInt(h.leaves,0,3)?h.leaves:0,task:okInt(h.task,0,3)?h.task:null,code:typeof h.code==='string'?h.code.slice(0,40):'',seed:okInt(h.seed,0,4294967295)?h.seed:null,layoutId:[0,1,2].includes(h.layoutId)?h.layoutId:null,rev:okInt(h.rev,1,99)?h.rev:null}));
 data.held=cleanHeld(raw.held);
 data.save=raw.save?C.hydrate(raw.save):null;if(raw.save&&!data.save){bad('进行中的局');if(!strict){hold(data,from,raw.save,'unrecoverable');heldNew++;}}
 data.logs=cleanLogs(raw.logs);data.migratedFrom=typeof raw.migratedFrom==='string'?raw.migratedFrom.slice(0,30):null;data.resetAt=isIso(raw.resetAt===undefined?null:raw.resetAt)?(raw.resetAt===undefined?null:raw.resetAt):null;
 normalizeUnlock(data,C);
 return{data,error,heldNew};}
const isLevelsShape=(raw,v)=>isObj(raw)&&raw.version===v;
/* M（TeaMeta）可选：按已保存的合法主线成绩补齐图鉴与成就，标记为“根据旧进度补记”（幂等）。 */
function load(storage,C,M){const cur=readJSON(storage,KEY);let error=cur.error,migrated=false,from=null,data,heldNew=0;const raw=cur.value;
 if(isLevelsShape(raw,DATA_VERSION)){const r=sanitize(raw,C,KEY);data=r.data;heldNew=r.heldNew;error=error||r.heldNew>0;}
 else{if(raw)error=true;
  for(const key of LEVEL_KEYS){const v=Number(key.slice(-1)),old=readJSON(storage,key);if(old.error){error=true;continue;}if(isLevelsShape(old.value,v)){const r=sanitize(old.value,C,key);data=r.data;error=error||r.heldNew>0;heldNew=r.heldNew;migrated=true;from=key;break;}}
  if(!data)for(const key of OLD_KEYS){const old=readJSON(storage,key);if(old.error){error=true;continue;}if(isObj(old.value)){const r=fromLegacy(old.value,C,key!=='chajian.v4');data=r.data;error=error||r.error;heldNew=r.heldNew;migrated=true;from=key;break;}}
  if(!data)data=base();
  if(migrated)data.migratedFrom=from;
  if(cur.error){let text=null;try{text=String(storage.getItem(KEY)).slice(0,200000);}catch(e){}if(text){hold(data,KEY,text,'corrupt');heldNew++;}}}
 normalizeUnlock(data,C);
 const backfill=M?M.evalAll(data,C,{legacy:true}):{album:[],achievements:[]};
 return{data,migrated,from,error,heldNew,backfill};}
function add(data,event,detail={},now=new Date()){data.logs.push(Object.assign({},{at:now.toISOString(),event},detail));if(data.logs.length>LOG_CAP)data.logs.splice(0,data.logs.length-LOG_CAP);}
function level(data,n){return data.levels[n]||(data.levels[n]={best:0,wins:0,plays:0});}
/* 通关结算：最好成绩只升不降，过关即解锁下一关（不要求三叶）。失败不调用；同一局由 settled 标记保证只结算一次。 */
function recordWin(data,n,leaves,C){const r=level(data,n),prevBest=r.best,prevUnlocked=data.unlocked;r.wins++;r.best=Math.max(r.best,leaves);if(n<levelCount(C))data.unlocked=Math.max(data.unlocked,n+1);return{leaves,prevBest,best:r.best,newlyUnlocked:data.unlocked>prevUnlocked?data.unlocked:0};}
function summary(data,C){const n=levelCount(C);let cleared=0,leaves=0;for(let i=1;i<=n;i++){const r=data.levels[i];if(r&&r.wins>0)cleared++;leaves+=r?r.best:0;}return{cleared,leaves,maxLeaves:n*3,total:n};}
/* 重置：清空全部进度（主线、叶片、茶单徽章、每日、图鉴、成就、最近对局、进行中的局、留存旧档），
   保留音效/振动/动画设置与本机试玩记录；带 resetAt 写回当前键，所以旧键不会再被迁移回来。 */
function resetData(prev){const d=base();for(const k of SETTINGS)d[k]=prev[k];d.logs=(prev.logs||[]).slice(-LOG_CAP);d.resetAt=new Date().toISOString();d.unlockReason='reset';return d;}
function payload(data,C){return JSON.stringify({app:'茶间三消',appVersion:VERSION,rulesVersion:RULES,exportedAt:new Date().toISOString(),note:'仅当前浏览器的本机试玩记录，不是进度备份；不代表其他玩家、真实留存、通过率或任何排行。',
 levels:Object.assign({},{unlocked:data.unlocked,unlockReason:data.unlockReason,progress:data.levels},summary(data,C)),heldSaves:data.held.length,classic:Object.assign({},{rulesVersion:2},data.classic),events:data.logs},null,2);}
const api={KEY,DATA_VERSION,VERSION,RULES,OLD_KEYS,LEVEL_KEYS,LOG_CAP,HELD_CAP,KEY_BEFORE_IMPORT,KEY_BEFORE_RESET,SETTINGS,base,sanitize,load,add,level,recordWin,summary,resetData,payload};root.TeaStore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
