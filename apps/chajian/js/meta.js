/* 茶间三消 v1.0 · 外围元数据（纯逻辑，无 DOM）：每日挑战记录、主题图鉴、成就、最近对局、茶单徽章、战绩文字、进度备份。
   所有记录都来自本机真实操作；不包含任何虚构玩家、排名或通过率。 */
(function(root){'use strict';
const DAILY_CAP=90,HISTORY_CAP=60,BACKUP_FORMAT='chajian-backup',BACKUP_VERSION=2,BACKUP_MAX=2*1024*1024;
const CHAPTERS=[['fruit','第一章'],['snack','第二章'],['goods','第三章'],['pets','第四章'],['sea','第五章'],['plants','第六章'],['stationery','第七章'],['toys','第八章'],['travel','第九章'],['vehicles','第十章']];
/* 固定6项成就，条件只依赖主线成绩，当前版本都能完成 */
const ACHIEVEMENTS=[
 {id:'first_clear',name:'首次主线通关',desc:'任意主线关卡通关一次',goal:1,value:(d,C)=>Math.min(1,cleared(d,C))},
 {id:'fruit_all',name:'水果摊收齐',desc:'第1—4关全部至少通关一次',goal:4,value:(d,C)=>chapterCleared(d,C,'fruit')},
 {id:'snack_all',name:'零食铺收齐',desc:'第5—8关全部至少通关一次',goal:4,value:(d,C)=>chapterCleared(d,C,'snack')},
 {id:'all_twelve',name:'十二关皆通',desc:'原前12关全部至少通关一次',goal:12,value:(d,C)=>C.LEVELS.filter(L=>L.n<=12&&(d.levels[L.n]||{}).wins>0).length},
 {id:'first_three',name:'第一份三叶',desc:'任意主线关卡最佳达到3叶',goal:1,value:(d,C)=>C.LEVELS.some(L=>((d.levels[L.n]||{}).best||0)>=3)?1:0},
 {id:'leaves_36',name:'三十六片叶',desc:'原前12关最佳叶片合计36',goal:36,value:(d,C)=>C.LEVELS.filter(L=>L.n<=12).reduce((a,L)=>a+((d.levels[L.n]||{}).best||0),0)},
 {id:'all_hundred',name:'百关通关',desc:'100关全部至少通关一次',goal:100,value:(d,C)=>cleared(d,C)},
 {id:'leaves_300',name:'三百片叶',desc:'100关最佳叶片合计300',goal:300,value:(d,C)=>leaves(d,C)}];
function cleared(d,C){return C.LEVELS.filter(L=>(d.levels[L.n]||{}).wins>0).length;}
function leaves(d,C){return C.LEVELS.reduce((a,L)=>a+((d.levels[L.n]||{}).best||0),0);}
function chapterLevels(C,theme){return C.LEVELS.filter(L=>L.theme===theme).map(L=>L.n);}
function chapterCleared(d,C,theme){return chapterLevels(C,theme).filter(n=>(d.levels[n]||{}).wins>0).length;}
/* 图鉴：章节4关全部至少通关一次即解锁整套10张。返回本次新解锁的章节。 */
function evalAlbum(d,C,{legacy=false,now=new Date()}={}){const out=[];for(const [theme] of CHAPTERS){if(d.album[theme])continue;const lv=chapterLevels(C,theme);if(lv.length&&lv.every(n=>(d.levels[n]||{}).wins>0)){d.album[theme]=legacy?{at:null,legacy:true}:{at:now.toISOString(),legacy:false};out.push(theme);}}return out;}
function evalAchievements(d,C,{legacy=false,now=new Date()}={}){const out=[];for(const a of ACHIEVEMENTS){if(d.achievements[a.id])continue;if(a.value(d,C)>=a.goal){d.achievements[a.id]=legacy?{at:null,legacy:true}:{at:now.toISOString(),legacy:false};out.push(a.id);}}return out;}
function evalAll(d,C,opts){return{album:evalAlbum(d,C,opts),achievements:evalAchievements(d,C,opts)};}
function achievementView(d,C){return ACHIEVEMENTS.map(a=>(Object.assign({},a,{progress:Math.min(a.goal,a.value(d,C)),state:d.achievements[a.id]||null})));}
/* 茶单徽章：只在本局通关且茶单达成时点亮，幂等 */
function recordBadge(d,g){if(!g||g.kind!=='level'||g.status!=='won'||!g.task||g.task.step<3)return false;const r=d.levels[g.level]||(d.levels[g.level]={best:0,wins:0,plays:0});if(r.teaBadge)return false;r.teaBadge=true;return true;}
/* ---------- 每日挑战（经典规则2，北京时间日期）---------- */
function dailyRec(d,info){const k=info.date;let r=d.daily.days[k];if(!r)r=d.daily.days[k]={date:k,seed:info.seed>>>0,layoutId:info.layoutId,attempts:0,wins:0,bestPct:0,bestLeaves:0,lastAt:null};pruneDaily(d);return d.daily.days[k]||r;}
function pruneDaily(d){const keys=Object.keys(d.daily.days).sort();while(keys.length>DAILY_CAP)delete d.daily.days[keys.shift()];}
function dailyStart(d,info,now=new Date()){const r=dailyRec(d,info);r.attempts++;r.lastAt=now.toISOString();return r;}
/* 进度只升不降；通关只记一次（由局的 settled 标记保证） */
function dailyProgress(d,g,{won=false}={},now=new Date()){if(!g||!g.daily)return null;const info={date:g.daily.date,seed:g.seed,layoutId:g.layoutId};const r=dailyRec(d,info);r.bestPct=Math.max(r.bestPct,Math.round(g.matched/g.total*100));if(won){r.wins++;r.bestLeaves=Math.max(r.bestLeaves,leavesOfGame(g));}r.lastAt=now.toISOString();return r;}
function leavesOfGame(g){if(g.status!=='won')return 0;if((g.toolsUsed||0)===0&&(g.peak||0)<=5)return 3;if((g.toolsUsed||0)<=1)return 2;return 1;}
function isTodayDaily(C,mode,seed,layoutId,now=new Date()){const t=C.daily(now);return mode==='challenge'&&(seed>>>0)===t.seed&&layoutId===t.layoutId?t:null;}
/* ---------- 最近结束的对局（按局 id 更新；失败后退回续玩会先撤下这条）---------- */
function historyEntry(g,C,extra={}){const lv=g.kind==='level';return Object.assign({},{rid:g.rid||'',at:new Date().toISOString(),mode:lv?'level':g.daily?'daily':'classic',level:lv?g.level:null,date:g.daily?g.daily.date:null,outcome:g.status,pct:Math.round(g.matched/g.total*100),tools:g.toolsUsed||0,peak:g.peak||0,leaves:lv||g.daily?leavesOfGame(g):0,task:lv&&g.task?g.task.step:null,code:C.code(g)||'',seed:g.seed,layoutId:lv?null:g.layoutId,rev:lv?g.rev:null},extra);}
function upsertHistory(d,entry){const i=d.history.findIndex(h=>h.rid&&h.rid===entry.rid);if(i>=0)d.history.splice(i,1);d.history.push(entry);if(d.history.length>HISTORY_CAP)d.history.splice(0,d.history.length-HISTORY_CAP);}
function dropHistory(d,rid){const i=d.history.findIndex(h=>h.rid===rid);if(i>=0)d.history.splice(i,1);}
/* ---------- 个人记录里的快捷入口（都遵守解锁）---------- */
function quickTargets(d,C){const open=n=>n<=d.unlocked;const L=C.LEVELS.map(x=>x.n);
 return{leaf:L.find(n=>open(n)&&(d.levels[n]||{}).wins>0&&(d.levels[n].best||0)<3)||null,
  tea:L.find(n=>open(n)&&n>=C.TASK_FROM&&!(d.levels[n]||{}).teaBadge)||null,
  clear:L.find(n=>open(n)&&!((d.levels[n]||{}).wins>0))||null};}
function summary(d,C){return{cleared:cleared(d,C),leaves:leaves(d,C),maxLeaves:C.LEVELS.length*3,total:C.LEVELS.length,badges:C.LEVELS.filter(L=>(d.levels[L.n]||{}).teaBadge).length,badgeTotal:C.LEVELS.filter(L=>L.n>=C.TASK_FROM).length,album:CHAPTERS.filter(([t])=>d.album[t]).length*10,albumTotal:CHAPTERS.length*10,achievements:ACHIEVEMENTS.filter(a=>d.achievements[a.id]).length,achievementTotal:ACHIEVEMENTS.length};}
/* ---------- 战绩文字（来自真实结算）---------- */
function shareText(g,C,CFG){const lines=[];const code=C.code(g);
 if(g.kind==='level'){const th=CFG.themes[C.themeOf(g)].name;const lv=leavesOfGame(g);lines.push(`茶间三消 · 第${g.level}关（${th}）${g.status==='won'?`通关，${lv}叶`:`未通关，消除 ${Math.round(g.matched/g.total*100)}%`}`);lines.push(`道具 ${g.toolsUsed||0} 个 · 槽内最多 ${g.peak||0} 张`+(g.task?` · 茶单${g.task.step>=3?'达成':`${g.task.step}/3`}`:''));}
 else{const head=g.daily?`茶间三消 · 每日挑战 ${g.daily.date}`:'茶间三消 · 经典茶点';lines.push(`${head} · ${g.status==='won'?`通关，${leavesOfGame(g)}叶`:`消除 ${Math.round(g.matched/g.total*100)}%`}`);lines.push(`道具 ${g.toolsUsed||0} 个 · 槽内最多 ${g.peak||0} 张`);}
 lines.push(code?`同局码 ${code}（在“输入同局码”中打开同一开局）`:'这一局来自旧版本，无法提供可靠的同局码');return lines.join('\n');}
/* ---------- 完整进度备份 ---------- */
function makeBackup(d,S,now=new Date()){return JSON.stringify({format:BACKUP_FORMAT,formatVersion:BACKUP_VERSION,app:'茶间三消',appVersion:S.VERSION,exportedAt:now.toISOString(),note:'茶间三消本机进度备份，可在“设置 → 导入进度备份”恢复。不是试玩记录。',data:d});}
/* ---------- 完整备份的严格校验 ----------
   与“迁移旧档”的宽容恢复分开：备份里任何字段缺失、类型不对、数值越界、上下文不一致，都整体拒绝，
   不做“删掉坏字段再导入”。只读取 JSON 数据，不执行任何内容。返回可读的错误原因，合法时返回 null。 */
const isObj=x=>!!x&&typeof x==='object'&&!Array.isArray(x),int=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b,isIso=s=>typeof s==='string'&&s.length<40&&!isNaN(Date.parse(s)),isDateStr=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
const SET_KEYS=['sound','vibrate','reduceMotion'],FLAG_KEYS=['ruleSeen','leafSeen','roomSeen','basicsSeen','matchSeen','teaSeen','dailySeen'];
const TOP_KEYS=new Set(['version','rules',...SET_KEYS,...FLAG_KEYS,'classic','levels','unlocked','unlockReason','daily','album','achievements','history','save','held','logs','migratedFrom','resetAt']);
function strictStamp(x){if(!isObj(x)||typeof x.legacy!=='boolean')return false;if(x.legacy)return x.at===null||isIso(x.at);return isIso(x.at);} /* 非补记的达成必须有真实日期；补记的日期可为空 */
function strictSave(raw,C){if(!isObj(raw))return '进行中的局格式不对';
 if(raw.kind==='level'){if(!int(raw.rev,1,99)||!C.levelConf(raw.level,raw.rev))return '进行中的关卡局缺少有效的生成修订';
  if(raw.task!==undefined){const t=raw.task,kinds=C.levelKinds(raw.level,raw.rev);if(!C.validTask(t,kinds))return '进行中的局茶单数据不合法';if(raw.level<C.TASK_FROM||raw.revUnverified)return '这一局不应带茶单';const exp=C.teaOrder(raw.level,raw.seed,raw.rev);if(!exp||JSON.stringify(exp.targets)!==JSON.stringify(t.targets))return '茶单目标与这一局的开局不一致';}
  if(raw.revUnverified!==undefined&&raw.revUnverified!==true)return '进行中的局修订标记不合法';}
 else if(raw.kind!==undefined)return '进行中的局类型不明';
 else if(raw.daily!==undefined){if(!isObj(raw.daily)||!isDateStr(raw.daily.date)||!C.dailyFor(raw.daily.date))return '每日局的日期不合法';if(!C.dailyMatches(raw))return `每日局（${raw.daily.date}）的开局与该日期的每日挑战不一致`;}
 if(raw.history!==undefined){if(!Array.isArray(raw.history)||raw.history.length>3)return '进行中的局回退记录不合法';for(const h of raw.history){if(!isObj(h))return '进行中的局回退记录不合法';if(h.taskStep!==undefined){if(!raw.task||!int(h.taskStep,0,3)||h.taskStep>raw.task.step)return '回退记录里的茶单进度不合法';}else if(raw.task&&raw.history.length&&raw.kind==='level')return '回退记录缺少茶单进度';}}
 const h=C.hydrate(raw);if(!h)return '进行中的局牌面或状态不合法';
 const keep=['tiles','initialTiles','tray','reserve','matched','moves','status','tools','toolsUsed','peak','task','daily','rev','level','seed','layoutId','mode'];for(const k of keep)if(JSON.stringify(raw[k])!==JSON.stringify(h[k]))return '进行中的局有无法原样恢复的字段（'+k+'）';
 if(Array.isArray(raw.history)&&h.history.length!==raw.history.length)return '进行中的局回退记录不合法';
 return null;}
function strictHistoryEntry(h,C){if(!isObj(h)||!['level','daily','classic'].includes(h.mode)||!['won','failed'].includes(h.outcome)||!int(h.pct,0,100)||!int(h.tools,0,3)||!int(h.peak,0,7)||!int(h.leaves,0,3)||typeof h.rid!=='string'||typeof h.code!=='string')return false;if(h.at!==null&&!isIso(h.at))return false;
 if(h.mode==='level'&&(!int(h.level,1,C.LEVELS.length)||!(h.task===null||int(h.task,0,3))))return false;if(h.mode==='daily'&&(!isDateStr(h.date)||!C.dailyFor(h.date)))return false;return true;}
function strictData(d,C){if(!isObj(d))return '没有备份数据';if(![7,8].includes(d.version)||d.rules!==3)return '数据版本或规则版本不合法';for(const k of Object.keys(d))if(!TOP_KEYS.has(k))return `含有未知字段「${String(k).slice(0,20)}」`;
 for(const k of [...SET_KEYS,...FLAG_KEYS])if(typeof d[k]!=='boolean')return `设置项「${k}」缺失或类型不对`;
 const c=d.classic;if(!isObj(c)||typeof c.easyDone!=='boolean'||!int(c.wins,0,1e9)||!int(c.legacyWins,0,1e9)||!(Number.isFinite(c.best)&&c.best>=0&&c.best<=100)||!(Number.isFinite(c.legacyBest)&&c.legacyBest>=0&&c.legacyBest<=100))return '经典茶点成绩缺失或不合法';
 if(!isObj(d.levels))return '关卡成绩缺失';for(const [k,r] of Object.entries(d.levels)){const n=Number(k);if(!int(n,1,C.LEVELS.length)||String(n)!==k)return '关卡成绩里有不存在的关卡';if(!isObj(r)||!int(r.best,0,3)||!int(r.wins,0,1e9)||!int(r.plays,0,1e9))return `第${k}关成绩不合法`;if(r.teaBadge!==undefined&&(r.teaBadge!==true||n<C.TASK_FROM))return `第${k}关茶单徽章不合法`;if((r.best>0||r.teaBadge)&&r.wins<1)return `第${k}关没有通关却有叶片或徽章`;}
 if(!int(d.unlocked,1,C.LEVELS.length))return '解锁进度不合法';if(typeof d.unlockReason!=='string')return '解锁来源缺失';
 if(!isObj(d.daily)||!isObj(d.daily.days))return '每日挑战记录缺失或格式不对';if(Object.keys(d.daily.days).length>DAILY_CAP)return '每日挑战记录超过90天上限';
 for(const [k,r] of Object.entries(d.daily.days)){const info=C.dailyFor(k);if(!info)return `每日记录日期「${String(k).slice(0,12)}」不合法`;if(!isObj(r)||r.date!==k||r.seed!==info.seed||r.layoutId!==info.layoutId)return `${k} 的每日记录与该日期的每日开局不一致`;if(!int(r.attempts,0,1e9)||!int(r.wins,0,1e9)||!int(r.bestPct,0,100)||!int(r.bestLeaves,0,3)||(r.wins>0&&r.bestPct!==100)||(r.bestLeaves>0&&r.wins<1)||!(r.lastAt===null||isIso(r.lastAt)))return `${k} 的每日记录数值不合法`;}
 if(!isObj(d.album))return '图鉴数据缺失';for(const [k,v] of Object.entries(d.album)){if(!CHAPTERS.some(([t])=>t===k))return '图鉴里有不存在的章节';if(!strictStamp(v))return `图鉴「${k}」的解锁记录不合法`;if(!chapterLevels(C,k).every(n=>(d.levels[n]||{}).wins>0))return `图鉴「${k}」已解锁，但对应章节没有全部通关`;}
 if(!isObj(d.achievements))return '成就数据缺失';for(const [k,v] of Object.entries(d.achievements)){const a=ACHIEVEMENTS.find(x=>x.id===k);if(!a)return '成就里有不存在的项目';if(!strictStamp(v))return `成就「${a.name}」的达成记录不合法（缺少达成时间）`;if(a.value(d,C)<a.goal)return `成就「${a.name}」已达成，但主线成绩不满足条件`;}
 if(!Array.isArray(d.history)||d.history.length>HISTORY_CAP)return '最近对局记录不合法';if(!d.history.every(h=>strictHistoryEntry(h,C)))return '最近对局记录里有不合法的条目';
 if(!Array.isArray(d.held)||d.held.length>3||!d.held.every(h=>isObj(h)&&typeof h.from==='string'&&typeof h.reason==='string'))return '留存的旧存档格式不合法'; /* held 原件不做游戏状态恢复，只校验外层 */
 if(!Array.isArray(d.logs)||d.logs.length>1500||!d.logs.every(x=>isObj(x)&&typeof x.event==='string'&&typeof x.at==='string'))return '试玩记录格式不合法';
 if(d.migratedFrom!==null&&typeof d.migratedFrom!=='string')return '迁移来源不合法';if(d.resetAt!==null&&!isIso(d.resetAt))return '重置时间不合法';
 if(d.save!==null){const e=strictSave(d.save,C);if(e)return e;}
 return null;}
function parseBackup(text,S,C){if(typeof text!=='string'||!text.trim())return{ok:false,error:'文件是空的'};if(text.length>BACKUP_MAX)return{ok:false,error:'文件过大（上限 2 MB），不是本游戏的进度备份'};
 let obj;try{obj=JSON.parse(text);}catch(e){return{ok:false,error:'文件内容不完整或不是 JSON，可能被截断'};}
 if(!isObj(obj))return{ok:false,error:'不是本游戏的进度备份'};
 if(obj.app==='茶间三消'&&Array.isArray(obj.events))return{ok:false,error:'这是“试玩记录”，不是进度备份，不能用来恢复进度'};
 if(obj.format!==BACKUP_FORMAT)return{ok:false,error:'不是本游戏的进度备份'};
 if(![1,BACKUP_VERSION].includes(obj.formatVersion))return{ok:false,error:`备份格式版本 ${String(obj.formatVersion).slice(0,10)} 不受支持`};
 const raw=obj.data,legacy=obj.formatVersion===1;
 if(!isObj(raw)||raw.version!==(legacy?7:S.DATA_VERSION))return{ok:false,error:'备份里的数据版本不受支持'};
 /* Old format is checked under its original 12-level limits, not expanded limits. */
 let err;try{if(legacy){
  const legacyC=Object.assign({},C,{LEVELS:C.LEVELS.filter(L=>L.n<=12)});
  if(Object.keys(raw.album||{}).some(t=>!['fruit','snack','goods'].includes(t))||Object.keys(raw.achievements||{}).some(id=>!ACHIEVEMENTS.slice(0,6).some(a=>a.id===id)))err='旧版备份含有新版收藏或成就';
  else if((raw.save||{}).kind==='level'&&(![1,2].includes(raw.save.rev)||raw.save.level>12))err='旧版备份含有不属于该版本的关卡';
  else err=strictData(raw,legacyC);
 }else err=strictData(raw,C);}catch(e){err='备份内容无法解析';}
 if(err)return{ok:false,error:'备份里有不合法的内容：'+err+'。已拒绝导入，当前进度没有改动'};
 const r=S.sanitize(raw,C,'backup',true);if(r.error)return{ok:false,error:'备份里有不合法的内容（'+r.error+'）。已拒绝导入，当前进度没有改动'};
 if(legacy){r.data.migratedFrom='backup.v7';evalAll(r.data,C,{legacy:true});}
 return{ok:true,data:r.data,exportedAt:typeof obj.exportedAt==='string'?obj.exportedAt.slice(0,40):'',appVersion:String(obj.appVersion||'').slice(0,20)};}
const api={strictData,strictSave,DAILY_CAP,HISTORY_CAP,BACKUP_FORMAT,BACKUP_VERSION,BACKUP_MAX,CHAPTERS,ACHIEVEMENTS,chapterLevels,evalAlbum,evalAchievements,evalAll,achievementView,recordBadge,dailyRec,dailyStart,dailyProgress,leavesOfGame,isTodayDaily,historyEntry,upsertHistory,dropHistory,quickTargets,summary,shareText,makeBackup,parseBackup};
root.TeaMeta=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
