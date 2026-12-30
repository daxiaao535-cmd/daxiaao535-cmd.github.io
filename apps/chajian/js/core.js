/* 茶间三消 v0.5 core · 规则2（经典，原样保留）+ 规则3（12关）。纯逻辑，无运行时依赖。 */
(function(root){'use strict';
const CFG=root.TeaConfig||(typeof require==='function'?require('./config.js'):null);
const TYPES=['tea','peach','mochi','rice','berry','dango','bamboo','orange','flower','cookie'],W=52,H=58,BW=360,BH=330,LAYOUTS=['叠层茶台','双屿茶台','花窗茶台'];
const clone=x=>JSON.parse(JSON.stringify(x)),integer=x=>Number.isInteger(x);
function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
function shuffle(a,r){for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

/* ---------- 规则2：经典牌局（与 v0.4 逐字一致，保证 T2 同局码重现） ---------- */
function layout(mode,id=0){const out=[],add=(z,c,r,x,y,p=53)=>{for(let row=0;row<r;row++)for(let col=0;col<c;col++)out.push({id:out.length,z,x:x+col*51,y:y+row*p,type:'',removed:false});};
 if(mode==='easy'){add(0,4,3,75,86);add(1,3,2,100,112);}
 else if(id===1){for(const [z,rows,x1,x2,y] of [[0,5,12,190,39],[1,4,18,184,64],[2,4,24,178,40],[3,3,20,182,90],[4,2,25,177,117]]){add(z,3,rows,x1,y,49);add(z,3,rows,x2,y,49);}}
 else if(id===2){add(0,6,6,27,30,48);add(1,6,4,27,70,48);add(2,4,6,78,30,48);add(3,4,3,78,100,48);add(4,3,4,103,78,48);}
 else{add(0,6,5,27,39);add(1,6,4,22,66);add(2,5,4,52,39);add(3,4,4,77,67);add(4,4,3,76,94);add(5,3,2,102,120);}return out;}
function overlaps(a,b){return Math.min(a.x+W,b.x+W)-Math.max(a.x,b.x)>7&&Math.min(a.y+H,b.y+H)-Math.max(a.y,b.y)>7;}
function blockers(tiles,t){return tiles.filter(q=>!q.removed&&q.z>t.z&&overlaps(t,q));}
function available(tiles,t){return !t.removed&&blockers(tiles,t).length===0;}
function order(tiles,r){const copy=clone(tiles),out=[];while(copy.some(t=>!t.removed)){const a=copy.filter(t=>available(copy,t));if(!a.length)throw Error('Invalid board');const t=a[Math.floor(r()*a.length)];out.push(t.id);t.removed=true;}return out;}
function create(mode='easy',seed=Date.now()>>>0,layoutId=0){mode=mode==='challenge'?'challenge':'easy';seed=seed>>>0;layoutId=mode==='easy'?0:([0,1,2].includes(layoutId)?layoutId:0);const r=rng(seed),tiles=layout(mode,layoutId),solution=order(tiles,r),kinds=TYPES.slice(0,mode==='easy'?4:10);let deck=[],groups=[];for(let i=0;i<tiles.length/3;i++){if(!deck.length)deck=shuffle([...kinds],r);groups.push(deck.pop());}solution.forEach((id,i)=>tiles[id].type=groups[Math.floor(i/3)]);return{version:2,rules:2,mode,seed,layoutId,total:tiles.length,tiles,initialTiles:clone(tiles),solution,tray:[],reserve:[],matched:0,moves:0,status:'playing',tools:{undo:1,shuffle:1,stash:1},toolsUsed:0,peak:0,history:[],starts:{},lastMove:null,settled:false};}

/* ---------- 规则3：12关 ---------- */
/* 关卡生成修订（rev）：rev 1 = v0.5.0 原始配置（同局码 L3-），rev 2 = v0.5.1 配置（同局码 L3R2-）。
   每局存档和同局码都带着生成它的修订号，旧码、旧存档永远按自己的修订重现，不会套用新配置。 */
const REVS=CFG.revisions,CURRENT_REV=CFG.currentRev,REV_LIST=Object.keys(REVS).map(Number).sort((a,b)=>a-b),LEVELS=REVS[CURRENT_REV],THEMES=CFG.themes,LEAF=CFG.leaves;
const isRev=rev=>Number.isInteger(rev)&&!!REVS[rev];
function levelConf(n,rev=CURRENT_REV){return isRev(rev)&&Number.isInteger(n)&&REVS[rev][n-1]||null;}
function levelKinds(n,rev=CURRENT_REV){const L=levelConf(n,rev);return L?THEMES[L.theme].icons.slice(0,L.kinds):[];}
function themeOf(g){return g&&g.kind==='level'?levelConf(g.level,g.rev).theme:'tea';}
function kindsOf(g){return g&&g.kind==='level'?levelKinds(g.level,g.rev):TYPES.slice(0,g&&g.mode==='easy'?4:10);}
const half=v=>Math.round(v*2)/2;
function buildLayout(spec){const out=[];for(const s of spec){let z,c,r,x,y,px=51,py=53;if(Array.isArray(s)){let dx,dy;[z,c,r,dx=0,dy=0,px=51,py=53]=s;x=half((BW-(px*(c-1)+W))/2+dx);y=half((BH-(py*(r-1)+H))/2+dy+6);}else{({z,c,r,x,y}=s);px=s.px||51;py=s.py||53;}for(let row=0;row<r;row++)for(let col=0;col<c;col++)out.push({id:out.length,z,x:x+col*px,y:y+row*py,type:'',removed:false});}return out;}
const layoutCache=new WeakMap();
function levelLayout(n,rev=CURRENT_REV){const spec=levelConf(n,rev).layout;if(!layoutCache.has(spec))layoutCache.set(spec,buildLayout(spec));return clone(layoutCache.get(spec));}
/* 合法取牌顺序：dig 越大越偏向刚被翻开的牌（向下挖），保证每一步都是当时真实可取的牌。 */
function digOrder(tiles,r,dig){const n=tiles.length,above=tiles.map(t=>tiles.filter(q=>q.z>t.z&&overlaps(t,q)).map(q=>q.id)),below=tiles.map(()=>[]);above.forEach((list,id)=>list.forEach(b=>below[b].push(id)));const left=above.map(a=>a.length),removed=new Array(n).fill(false),fresh=new Array(n).fill(0),out=[];let step=0;
 while(out.length<n){step++;const a=[];for(let i=0;i<n;i++)if(!removed[i]&&left[i]===0)a.push(i);let total=0;const w=a.map(i=>{const v=1+dig*8*(fresh[i]?Math.pow(.6,step-fresh[i]):0);total+=v;return v;});let x=r()*total,k=0;while(k<a.length-1&&(x-=w[k])>=0)k++;const id=a[k];removed[id]=true;out.push(id);for(const b of below[id]){if(--left[b]===0)fresh[b]=step;}}
 return out;}
/* 沿合法顺序分配牌型：保持即时消除后积压 ≤ cap，并按参数让多组同款交错。 */
function assignTypes(sol,kinds,r,gen){const groups=sol.length/3;let pool=[],deck=[];for(let i=0;i<groups;i++){if(!deck.length)deck=shuffle([...kinds],r);pool.push(deck.pop());}const open=[],types=[];let occ=0;
 for(let i=0;i<sol.length;i++){const warm=i<(gen.warm||0),maxOpen=warm?1:Math.min(gen.maxOpen,gen.cap-1),cont=open.filter(g=>g.count===2||occ+1<=gen.cap),openKinds=new Set(open.map(g=>g.kind)),fresh=pool.findIndex(k=>!openKinds.has(k)),canOpen=fresh>=0&&open.length<maxOpen&&occ+1<=gen.cap;let grp;
  if(canOpen&&(!cont.length||r()<(warm?0:gen.pOpen))){grp={kind:pool.splice(fresh,1)[0],count:0};open.push(grp);}
  else{grp=r()<(warm?0:gen.hold)?cont[cont.length-1]:cont[0];}
  grp.count++;types.push(grp.kind);if(grp.count===3){open.splice(open.indexOf(grp),1);occ-=2;}else occ++;
  if(occ>gen.cap)throw Error('cap');}
 if(open.length||pool.length)throw Error('unbalanced');return types;}
function generate(n,seed,rev=CURRENT_REV){const L=levelConf(n,rev),r=rng((seed^Math.imul(n,0x9E3779B1))>>>0),tiles=levelLayout(n,rev),sol=digOrder(tiles,r,L.gen.dig),types=assignTypes(sol,levelKinds(n,rev),r,L.gen);sol.forEach((id,i)=>tiles[id].type=types[i]);return{tiles,solution:sol};}
function createLevel(n,seed,rev=CURRENT_REV){const L=levelConf(n,rev);if(!L)throw Error('level');seed=(seed===undefined?L.seed:seed)>>>0;const {tiles}=generate(n,seed,rev);return{version:3,rules:3,rev,kind:'level',mode:'level',level:n,seed,total:tiles.length,tiles,initialTiles:clone(tiles),tray:[],reserve:[],matched:0,moves:0,status:'playing',tools:{undo:1,shuffle:1,stash:1},toolsUsed:0,peak:0,history:[],starts:{},lastMove:null,settled:false};}
/* 仅供测试：该初局的一条无道具、积压≤5 的合法路线。正式界面不调用。 */
function solutionOf(n,seed,rev=CURRENT_REV){return generate(n,seed>>>0,rev).solution;}
/* ---------- 茶单（第5关起的可选目标）----------
   从该初局“无道具、积压≤5”合法路线的实际三消顺序里确定性选3项（优先不同种类），
   所以至少存在一条能完成茶单的合法路线。只读生成器，不改变开局。 */
const TASK_V=1,TASK_FROM=5;
function matchSequence(n,seed,rev){const g=createLevel(n,seed,rev),seq=[];for(const id of solutionOf(n,seed,rev)){const r=pick(g,id);if(r.matched)seq.push(r.type);}if(g.status!=='won')throw Error('path');return seq;}
function teaOrder(n,seed,rev=CURRENT_REV){if(n<TASK_FROM||!levelConf(n,rev))return null;seed>>>=0;const seq=matchSequence(n,seed,rev),k=seq.length,r=rng((seed^Math.imul(n*31+rev,0x85EBCA6B)^0x7EA51)>>>0);let pickIdx=null;
 const band=(a,b)=>a+Math.floor(r()*(b-a));
 for(let t=0;t<40&&!pickIdx;t++){const i=band(0,Math.floor(k/3)),j=band(Math.floor(k/3),Math.floor(2*k/3)),l=band(Math.floor(2*k/3),k);if(new Set([seq[i],seq[j],seq[l]]).size===3)pickIdx=[i,j,l];}
 if(!pickIdx){outer:for(let i=0;i<k;i++)for(let j=i+1;j<k;j++)for(let l=j+1;l<k;l++)if(new Set([seq[i],seq[j],seq[l]]).size===3){pickIdx=[i,j,l];break outer;}}
 if(!pickIdx)pickIdx=[0,Math.floor(k/2),k-1];
 return{v:TASK_V,targets:pickIdx.map(i=>seq[i]),step:0};}
/* 给新开的主线局挂上茶单；修订未确认或第5关以前不挂 */
function attachTask(g){if(g&&g.kind==='level'&&!g.revUnverified&&g.level>=TASK_FROM){g.task=teaOrder(g.level,g.seed,g.rev);}return g;}
function validTask(t,kinds){return t&&typeof t==='object'&&t.v===TASK_V&&Array.isArray(t.targets)&&t.targets.length===3&&t.targets.every(x=>kinds.includes(x))&&Number.isInteger(t.step)&&t.step>=0&&t.step<=3;}
function leavesOf(g){if(!g||g.status!=='won')return 0;if((g.toolsUsed||0)<=LEAF.threeMaxTools&&(g.peak||0)<=LEAF.threeMaxPeak)return 3;if((g.toolsUsed||0)<=LEAF.twoMaxTools)return 2;return 1;}
function potentialLeaves(g){if(!g||g.status==='failed')return 0;if((g.toolsUsed||0)<=LEAF.threeMaxTools&&(g.peak||0)<=LEAF.threeMaxPeak)return 3;if((g.toolsUsed||0)<=LEAF.twoMaxTools)return 2;return 1;}

/* ---------- 两种规则共用的回合逻辑 ---------- */
function snapshot(g){const s={tiles:g.tiles,tray:g.tray,reserve:g.reserve,matched:g.matched,moves:g.moves,status:g.status,starts:g.starts,lastMove:g.lastMove};if(g.task)s.taskStep=g.task.step;return clone(s);}
function remember(g){g.history.push(snapshot(g));if(g.history.length>3)g.history.shift();}
function noteStart(g,type,boardId){if(g.tray.includes(type))return;g.starts[type]={boardOthers:g.tiles.filter(t=>t.id!==boardId&&t.type===type&&available(g.tiles,t)).length,reserveOthers:g.reserve.filter(t=>t===type).length,move:g.moves+1};}
function apply(g,type){let index=g.tray.lastIndexOf(type)+1;if(!index)index=g.tray.length;g.tray.splice(index,0,type);g.moves++;g.lastMove.trayIndex=index;const indices=g.tray.map((t,i)=>t===type?i:-1).filter(i=>i>=0),matched=indices.length>=3;let taskAdvanced=false;if(matched){for(let n=0;n<3;n++)g.tray.splice(g.tray.indexOf(type),1);g.matched+=3;delete g.starts[type];
  /* 茶单：只有当前目标种类的一次三消推进一步；其他三消不清零 */
  if(g.task&&g.task.step<g.task.targets.length&&g.task.targets[g.task.step]===type){g.task.step++;taskAdvanced=true;}}
 /* 最高积压（peak）：每次选牌及可能的即时消除处理完后，槽内未消除的牌数的全程最高值；飞入动画中的临时第三张不计，撤回不降低。 */
 g.peak=Math.max(g.peak||0,g.tray.length);
 g.status=g.tray.length>=7?'failed':g.tiles.every(t=>t.removed)&&!g.tray.length&&!g.reserve.length?'won':'playing';return{ok:true,type,matched,taskAdvanced,status:g.status,insertionIndex:index,matchedIndices:matched?indices:[]};}
function pick(g,id){if(g.status!=='playing')return{ok:false,reason:'ended'};const t=g.tiles.find(t=>t.id===id);if(!t||!available(g.tiles,t))return{ok:false,reason:'blocked'};remember(g);noteStart(g,t.type,t.id);g.lastMove={kind:'board',id,type:t.type};t.removed=true;return apply(g,t.type);}
function takeReserve(g,index){if(g.status!=='playing'||!g.reserve[index])return{ok:false};remember(g);const type=g.reserve.splice(index,1)[0];noteStart(g,type,-1);g.lastMove={kind:'reserve',type};return apply(g,type);}
function undoSteps(g){return Math.min(g.status==='failed'?3:1,g.history.length);}
function undo(g){const n=undoSteps(g);if(!g.tools.undo||!n||g.status==='won')return 0;const snap=clone(g.history[g.history.length-n]),step=snap.taskStep;delete snap.taskStep;Object.assign(g,snap);if(g.task&&Number.isInteger(step))g.task.step=step;g.history.length-=n;g.tools.undo--;g.toolsUsed=(g.toolsUsed||0)+1;g.settled=false;return n;}
function stash(g){if(g.status!=='playing'||!g.tools.stash||!g.tray.length||g.reserve.length)return false;g.reserve=g.tray.splice(0,Math.min(3,g.tray.length));g.tools.stash--;g.toolsUsed=(g.toolsUsed||0)+1;g.history=[];return true;}
function reshuffle(g){const remaining=g.tiles.filter(t=>!t.removed);if(g.status!=='playing'||!g.tools.shuffle||remaining.length<2)return false;const r=rng((g.seed+g.moves*977+1709)>>>0),types=shuffle(remaining.map(t=>t.type),r);remaining.forEach((t,i)=>t.type=types[i]);g.tools.shuffle--;g.toolsUsed=(g.toolsUsed||0)+1;g.history=[];return true;}
/* 原局重试：牌面取自这局自己的初始快照；保留每日身份、修订未确认标记和茶单目标（进度清零）。 */
function replay(g){const n=g.kind==='level'?createLevel(g.level,g.seed,g.rev):create(g.mode,g.seed,g.layoutId);const initial=g.initialTiles||n.initialTiles;n.tiles=clone(initial);n.initialTiles=clone(initial);
 if(g.daily)n.daily=clone(g.daily);if(g.revUnverified)n.revUnverified=true;if(g.task)n.task={v:g.task.v,targets:[...g.task.targets],step:0};return n;}
function fits(g,type){const inTray=g.tray.filter(t=>t===type).length,needed=3-inTray,board=g.tiles.filter(t=>t.type===type&&available(g.tiles,t)).length,reserve=g.reserve.filter(t=>t===type).length;return{inTray,needed,free:7-g.tray.length,board,reserve,enough:board+reserve>=needed,room:7-g.tray.length>=needed};}
function advice(g){if(g.status!=='playing')return '牌桌已保留，可回看后原局再试。';if(g.tray.length>=5)return '空位不多：优先补齐槽内同款，或使用暂存。';const good=kindsOf(g).find(t=>{const a=fits(g,t);return a.enough&&a.room;});return good?'有同款可凑三张；先确认空位够放，再收齐。':'同款还藏在下层：尽量少开新种类，先腾出空间。';}

/* ---------- 存档校验 ---------- */
function validTiles(a,n,kinds,geo){return Array.isArray(a)&&a.length===n&&a.every((t,i)=>t&&t.id===i&&kinds.includes(t.type)&&Number.isFinite(t.x)&&t.x>=0&&t.x<=BW-W+2&&Number.isFinite(t.y)&&t.y>=0&&t.y<=BH-H&&integer(t.z)&&t.z>=0&&t.z<=10&&typeof t.removed==='boolean'&&(!geo||geo[i].x===t.x&&geo[i].y===t.y&&geo[i].z===t.z));}
function validState(g,n,kinds,geo){if(!g||typeof g!=='object')return false;if(!validTiles(g.tiles,n,kinds,geo)||!Array.isArray(g.tray)||g.tray.length>7||!g.tray.every(t=>kinds.includes(t))||!Array.isArray(g.reserve)||g.reserve.length>3||!g.reserve.every(t=>kinds.includes(t))||!integer(g.matched)||g.matched<0||g.matched%3||!integer(g.moves)||g.moves<0||g.moves>20000||!['playing','failed','won'].includes(g.status))return false;const left=g.tiles.filter(t=>!t.removed).length;if(left+g.tray.length+g.reserve.length+g.matched!==n)return false;if(kinds.some(t=>g.tray.filter(v=>v===t).length>=3||(g.tiles.filter(q=>!q.removed&&q.type===t).length+g.tray.filter(v=>v===t).length+g.reserve.filter(v=>v===t).length)%3!==0))return false;return g.status==='failed'?g.tray.length===7:g.status==='won'?left===0&&!g.tray.length&&!g.reserve.length:g.tray.length<7;}
function validTools(g){return g.tools&&['undo','shuffle','stash'].every(k=>[0,1].includes(g.tools[k]));}
function assertValid(g){const n=(g||{}).mode==='easy'?18:(g||{}).mode==='challenge'?108:0;return !!(n&&[1,2].includes(g.version)&&integer(g.seed)&&g.seed>=0&&g.seed<=4294967295&&g.total===n&&validState(g,n,TYPES)&&validTools(g));}
function assertValidLevel(g,rev=g&&g.rev){if(!g||g.kind!=='level'||g.version!==3||!levelConf(g.level,rev)||!integer(g.seed)||g.seed<0||g.seed>4294967295)return false;const n=levelConf(g.level,rev).tiles,kinds=levelKinds(g.level,rev),geo=levelLayout(g.level,rev);return g.total===n&&validState(g,n,kinds,geo)&&validTools(g)&&integer(g.peak)&&g.peak>=0&&g.peak<=7&&integer(g.toolsUsed)&&g.toolsUsed>=0&&g.toolsUsed<=3;}
function hydrateHistory(g,check){const h=Array.isArray(g.history)?g.history:g.history?[g.history]:[];return h.filter(check).slice(-3).map(s=>(Object.assign({},s,{starts:s.starts&&typeof s.starts==='object'&&!Array.isArray(s.starts)?s.starts:{},lastMove:s.lastMove||null})));}
function hydrate(raw){if(raw&&raw.kind==='level')return hydrateLevel(raw);if(!assertValid(raw))return null;const g=clone(raw);if(g.daily!==undefined&&!dailyMatches(g))delete g.daily;g.version=2;g.rules=2;g.layoutId=[0,1,2].includes(g.layoutId)?g.layoutId:0;g.starts=g.starts&&typeof g.starts==='object'&&!Array.isArray(g.starts)?g.starts:{};g.history=hydrateHistory(g,s=>validState(s,g.total,TYPES));g.lastMove=g.lastMove||null;g.initialTiles=validTiles(g.initialTiles,g.total,TYPES)&&g.initialTiles.every(t=>!t.removed)?g.initialTiles:create(g.mode,g.seed,g.layoutId).tiles;g.toolsUsed=Math.max(integer(g.toolsUsed)?g.toolsUsed:0,3-g.tools.undo-g.tools.shuffle-g.tools.stash);g.peak=integer(g.peak)?Math.max(g.peak,g.tray.length):g.tray.length;g.settled=!!g.settled;return g;}
/* 没有修订号的旧关卡存档（v0.5.0 / v0.5.1 候选版）：用存档自带的初始快照逐一对照各修订的生成结果来识别，
   优先认定为 rev 1（原始 L3 的含义）。识别不出时只按几何判断能否恢复，并标记 revUnverified，界面不再为它给出同局码。 */
const sameTiles=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((t,i)=>t&&b[i].id===t.id&&b[i].x===t.x&&b[i].y===t.y&&b[i].z===t.z&&b[i].type===t.type&&t.removed===false);
function identifyRev(raw){if(!raw||raw.kind!=='level'||!integer(raw.seed)||raw.seed<0||raw.seed>4294967295)return null;
 for(const rev of REV_LIST){const L=levelConf(raw.level,rev);if(!L||raw.total!==L.tiles)continue;if(sameTiles(raw.initialTiles,generate(raw.level,raw.seed,rev).tiles))return{rev,verified:true};}
 for(const rev of REV_LIST){if(assertValidLevel(raw,rev))return{rev,verified:false};}return null;}
function hydrateLevel(raw){if(!raw||typeof raw!=='object')return null;let rev=raw.rev,unverified=!!raw.revUnverified;if(rev!==undefined&&!isRev(rev))return null;if(rev===undefined){const id=identifyRev(raw);if(!id)return null;rev=id.rev;unverified=!id.verified;}
 if(!assertValidLevel(raw,rev))return null;const g=clone(raw),kinds=levelKinds(g.level,rev),geo=levelLayout(g.level,rev);g.rev=rev;if(unverified)g.revUnverified=true;else delete g.revUnverified;g.rules=3;g.mode='level';g.starts=g.starts&&typeof g.starts==='object'&&!Array.isArray(g.starts)?g.starts:{};if(g.task!==undefined&&!validTask(g.task,kinds))delete g.task;g.history=hydrateHistory(g,s=>validState(s,g.total,kinds,geo));g.lastMove=g.lastMove||null;g.initialTiles=validTiles(g.initialTiles,g.total,kinds,geo)&&g.initialTiles.every(t=>!t.removed)?g.initialTiles:createLevel(g.level,g.seed,rev).tiles;g.toolsUsed=Math.max(g.toolsUsed,3-g.tools.undo-g.tools.shuffle-g.tools.stash);g.peak=Math.max(g.peak,g.tray.length);g.settled=!!g.settled;return g;}

/* ---------- 同局码 ---------- */
const sum36=text=>{let sum=0;for(const c of text)sum=(sum*31+c.charCodeAt(0))%1296;return sum.toString(36).toUpperCase().padStart(2,'0');};
const levelPrefix=rev=>rev===1?'L3':'L3R'+rev;
function code(g){if(g.kind==='level'){const rev=g.rev===undefined?1:g.rev;if(!isRev(rev)||g.revUnverified)return '';const text=`${levelPrefix(rev)}-${String(g.level).padStart(2,'0')}-${g.seed.toString(36).toUpperCase()}`;return text+'-'+sum36(text);}const text=`T2${g.mode==='easy'?'E':'C'}-${g.seed.toString(36).toUpperCase()}-${g.layoutId}`;return text+'-'+sum36(text);}
function parseCode(input){const s=String(input).trim().toUpperCase();let m=/^L3(?:R(\d{1,2}))?-(\d{2,3})-([0-9A-Z]{1,7})-([0-9A-Z]{2})$/.exec(s);if(m){const rev=m[1]===undefined?1:Number(m[1]),level=Number(m[2]),seed=parseInt(m[3],36);if(!levelConf(level,rev)||!Number.isSafeInteger(seed)||seed>4294967295)return null;const x={kind:'level',level,seed,rev};return code(x)===s?x:null;}
 m=/^T2([EC])-([0-9A-Z]{1,7})-([012])-([0-9A-Z]{2})$/.exec(s);if(!m)return null;const seed=parseInt(m[2],36);if(!Number.isSafeInteger(seed)||seed>4294967295||m[1]==='E'&&m[3]!=='0')return null;const x={kind:'classic',mode:m[1]==='E'?'easy':'challenge',seed,layoutId:Number(m[3])};return code(x)===s?x:null;}
function daily(date=new Date()){const shifted=new Date(date.getTime()+8*3600000),key=shifted.toISOString().slice(0,10);let seed=2166136261;for(const ch of 'chajian-r2-'+key){seed^=ch.charCodeAt(0);seed=Math.imul(seed,16777619)>>>0;}return{date:key,seed,layoutId:seed%3};}
/* 按“北京时间日期字符串”求那一天的每日开局（不依赖设备时区）。日期不存在（如 2026-02-30）返回 null。 */
function dailyFor(date){if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;const [y,m,d]=date.split('-').map(Number);const t=Date.UTC(y,m-1,d,4);if(!Number.isFinite(t))return null;const info=daily(new Date(t));return info.date===date?info:null;}
/* 每日身份是否与开局一致：经典挑战、种子与布局都等于该日期的既定开局 */
function dailyMatches(g){if(!g||!g.daily||typeof g.daily!=='object')return false;const info=dailyFor(g.daily.date);return !!info&&g.mode==='challenge'&&(g.seed>>>0)===info.seed&&g.layoutId===info.layoutId;}
const api={dailyFor,dailyMatches,TASK_V,TASK_FROM,teaOrder,attachTask,validTask,matchSequence,TYPES,W,H,BW,BH,LAYOUTS,LEVELS,THEMES,CURRENT_REV,REV_LIST,identifyRev,rng,shuffle,layout,overlaps,blockers,available,order,create,createLevel,levelConf,levelKinds,levelLayout,buildLayout,digOrder,assignTypes,solutionOf,themeOf,kindsOf,leavesOf,potentialLeaves,replay,pick,takeReserve,undo,undoSteps,stash,reshuffle,fits,advice,assertValid,assertValidLevel,hydrate,code,parseCode,daily};root.TeaCore=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
