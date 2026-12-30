(function(root){
'use strict';
// 茶间三消 · TapTap H5 小游戏运行层：画面、动画、音效、触控与激励视频助力。
// 规则、存档与元数据在 core.js / store.js / meta.js，本文件不改变任何规则。
const C=root.TeaCore, S=root.TeaStore, M=root.TeaMeta;
const raf=typeof requestAnimationFrame==='function'?requestAnimationFrame:(f=>{const t=setTimeout(()=>f(Date.now()),16);if(t&&t.unref)t.unref();return t;});
const VERSION='1.0.2';
const SHARE_IMG='assets/share.png';
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const ease={out:p=>1-Math.pow(1-p,3),inOut:p=>p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2,back:p=>{const c=1.6;return 1+(c+1)*Math.pow(p-1,3)+c*Math.pow(p-1,2);}};

function boot(wx){
 const canvas=wx.createCanvas(),ctx=canvas.getContext('2d');
 const storage={getItem:k=>wx.getStorageSync(k)||null,setItem:(k,v)=>wx.setStorageSync(k,v)};
 let data=S.load(storage,C,M).data,g=data.save||null,screen='home',page=0,buttons=[],scale=1,ox=0,oy=0,busy=false,last=0,bootDpr=1,pressed=null;
 const images={};
 const pal={bg:'#f5f0e4',ink:'#24453a',muted:'#7b857a',green:'#2f6b52',jade:'#3f8a68',jadeDark:'#1d4a38',card:'#fffcf5',gold:'#b98a3c',goldLine:'#dcc189',warn:'#f1d5c6'};
 const SERIF='"Songti SC","STSong","Noto Serif CJK SC","Source Han Serif SC",serif';

 // ---------- 音效与背景音乐 ----------
 const sfx={};
 for(const name of ['tap','pick','match','win','fail','shuffle','undo','stash']){try{const a=wx.createInnerAudioContext();a.src='assets/sfx/'+name+'.wav';sfx[name]=a;}catch(e){}}
 function sound(name){if(!data.sound)return;const a=sfx[name];if(!a)return;try{a.stop();a.play();}catch(e){}}
 // 背景音乐：偏好单独存放在 chajian.wechat.music（兼容 0.1.1 布尔值与 '0'/'1'），不进入主存档与备份
 const MUSIC_KEY='chajian.wechat.music';let musicOn=true,hidden=false,primed=false,bgm=null,bgmErr=false;
 try{const saved=wx.getStorageSync(MUSIC_KEY);if(saved===false||saved==='0')musicOn=false;}catch(e){}
 try{bgm=wx.createInnerAudioContext();bgm.src='assets/bgm.mp3';bgm.loop=true;bgm.volume=.32;if(bgm.onError)bgm.onError(()=>{bgmErr=true;});}catch(e){bgm=null;}
 function syncMusic(){if(!bgm||bgmErr)return;try{if(musicOn&&!hidden)bgm.play();else bgm.pause();}catch(e){}}
 function setMusic(on){musicOn=on;if(on)bgmErr=false;try{wx.setStorageSync(MUSIC_KEY,on?'1':'0');}catch(e){}syncMusic();}

 // ---------- 每日茶事与装扮（独立存储，不进入主存档与备份） ----------
 const GIFT_KEY='chajian.wechat.gift';
 const freshTasks=day=>({day,wins:0,three:0,daily:0,claimed:[false,false,false]});
 let gift={hints:3,sign:{last:'',streak:0},tasks:freshTasks(''),skin:{tile:'jade',table:'walnut'}};
 try{const v=JSON.parse(wx.getStorageSync(GIFT_KEY)||'null');if(v&&typeof v==='object'){const str=x=>typeof x==='string'?x:'',int=(x,d=0)=>Number.isInteger(x)&&x>=0?Math.min(x,9999):d;
  if(Number.isInteger(v.hints)&&v.hints>=0)gift.hints=Math.min(v.hints,99);
  if(v.sign)gift.sign={last:str(v.sign.last),streak:int(v.sign.streak)};
  if(v.tasks){const t=v.tasks;gift.tasks={day:str(t.day),wins:int(t.wins),three:int(t.three),daily:int(t.daily),claimed:[0,1,2].map(i=>!!(Array.isArray(t.claimed)&&t.claimed[i]))};}
  if(v.skin)gift.skin={tile:str(v.skin.tile)||'jade',table:str(v.skin.table)||'walnut'};}}catch(e){}
 function saveGift(){try{wx.setStorageSync(GIFT_KEY,JSON.stringify(gift));}catch(e){}}

 // ---------- 名茶关：每通过 10 关解锁一道（config.js 修订 90） ----------
 const MING_KEY='chajian.wechat.ming',MING_REV=90,MING_N=10;
 const mingConf=k=>C.levelConf(k,MING_REV),isMing=x=>!!(x&&x.kind==='level'&&x.rev===MING_REV);
 let ming={best:{},wins:{},plays:{},save:null},mingNew=false;
 try{const v=JSON.parse(wx.getStorageSync(MING_KEY)||'null');if(v&&typeof v==='object'){for(let k=1;k<=MING_N;k++){const b=v.best&&v.best[k],w=v.wins&&v.wins[k],p=v.plays&&v.plays[k];if(Number.isInteger(b)&&b>=1&&b<=3)ming.best[k]=b;if(Number.isInteger(w)&&w>0)ming.wins[k]=Math.min(w,1e6);if(Number.isInteger(p)&&p>0)ming.plays[k]=Math.min(p,1e6);}
  if(v.save&&!g){const h=C.hydrate(v.save);if(isMing(h)){ming.save=h;g=h;}}}}catch(e){}
 function saveMing(){try{wx.setStorageSync(MING_KEY,JSON.stringify(ming));}catch(e){}}
 const mingOpen=k=>{const r=data.levels[k*10];return !!(r&&r.wins);},mingDone=k=>!!ming.wins[k],mingCount=()=>{let n=0;for(let k=1;k<=MING_N;k++)if(ming.wins[k])n++;return n;};
 const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 let hintTarget=null;

 // ---------- 装扮：累计叶子解锁牌面与茶席 ----------
 const TILE_SKINS=[{id:'jade',name:'翠玉',need:0,base:['#57a47e','#2c6c51'],face:['#fffef9','#f2ead6'],rim:'#d3ae66'},{id:'celadon',name:'汝窑天青',need:45,base:['#8dbab3','#57867f'],face:['#f6faf6','#dcebe4'],rim:'#a7c6bd'},{id:'blue',name:'青花',need:120,base:['#4467ad','#243f78'],face:['#ffffff','#edf1f8'],rim:'#6a8bc8'}];
 const TABLE_SKINS=[{id:'walnut',name:'胡桃木',need:0,frame:['#a97a4b','#7b4d2c'],felt:['#e6eedd','#cbdbc5'],line:'#d2ae68'},{id:'bamboo',name:'竹席',need:30,frame:['#d6b26c','#a47b3b'],felt:['#f4eed6','#e3d7b0'],line:'#b98a3c'},{id:'zisha',name:'紫砂',need:90,frame:['#8c4b3b','#5b2b21'],felt:['#f1e6da','#ddccbc'],line:'#c9a27a'}];
 let leavesCache=0;const leavesNow=()=>leavesCache;
 const pickSkin=(list,id)=>{const s=list.find(x=>x.id===id);return s&&leavesNow()>=s.need?s:list[0];};
 const tileSkin=()=>pickSkin(TILE_SKINS,gift.skin.tile),tableSkin=()=>pickSkin(TABLE_SKINS,gift.skin.table);
 function setSkin(kind,s){if(leavesNow()<s.need){toast('累计 '+s.need+' 片叶子解锁');return;}gift.skin[kind]=s.id;saveGift();sound('stash');render();}

 // ---------- 每日茶事：7 天签到 + 3 个每日小任务 ----------
 const SIGN=[1,1,2,1,1,2,3];
 const yesterday=()=>{const d=new Date(Date.now()-864e5);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');};
 const TASKS=[{name:'清完 3 局关卡',goal:3,key:'wins'},{name:'完成今日每日挑战',goal:1,key:'daily'},{name:'拿到一次三片叶子',goal:1,key:'three'}];
 function tasksToday(){if(gift.tasks.day!==today())gift.tasks=freshTasks(today());return gift.tasks;}
 const signedToday=()=>gift.sign.last===today();
 function signIn(){if(signedToday())return;gift.sign.streak=gift.sign.last===yesterday()?gift.sign.streak+1:1;gift.sign.last=today();const r=SIGN[(gift.sign.streak-1)%7];gift.hints=Math.min(99,gift.hints+r);saveGift();sound('match');toast('签到成功：提示 +'+r);render();}
 function claimTask(i){const t=tasksToday(),d=TASKS[i];if(t.claimed[i]||t[d.key]<d.goal)return;t.claimed[i]=true;gift.hints=Math.min(99,gift.hints+1);saveGift();sound('match');toast('任务完成：提示 +1');render();}
 function perksDot(){const t=tasksToday();return !signedToday()||TASKS.some((d,i)=>!t.claimed[i]&&t[d.key]>=d.goal);}
 let perksOpen=false;
 function buzz(){if(data.vibrate&&wx.vibrateShort)try{wx.vibrateShort({type:'light'});}catch(e){}}

 // ---------- 微信分享与好友挑战（无诱导奖励） ----------
 const mmss=t=>Math.floor(t/60)+'分'+String(t%60).padStart(2,'0')+'秒';
 let winSecs=null;
 function shareTitle(){if(g&&g.status==='won'&&isMing(g)){const L=mingConf(g.level),n=C.leavesOf(g);return '我攻下了茶间三消的名茶难关「'+L.name+'」'+(n===3?'，还拿了满分三片叶子':'')+'！这一关你敢来吗？';}if(g&&g.status==='won'&&g.kind==='level')return '我在茶间三消第 '+g.level+' 关拿到 '+C.leavesOf(g)+' 片叶子，你也来清一桌？';if(g&&g.status==='won'&&g.daily)return winSecs?'我用 '+mmss(winSecs)+' 清完今日挑战，你能更快吗？':'今天的茶间三消每日挑战，我清完了！';return '一桌好物，三张成组 · 来茶间三消清一清';}
 function shareQuery(){if(!g||g.status!=='won')return '';if(isMing(g))return 'from=ming&k='+g.level+'&leaves='+C.leavesOf(g);if(g.kind==='level')return 'from=level&lv='+g.level+'&leaves='+C.leavesOf(g);if(g.daily)return 'from=daily&date='+g.daily.date+(winSecs?'&secs='+winSecs:'');return '';}
 function sharePayload(){return {title:shareTitle(),query:shareQuery(),imageUrl:SHARE_IMG};}
 try{if(wx.showShareMenu)wx.showShareMenu({withShareTicket:true,menus:['shareAppMessage','shareTimeline']});}catch(e){}
 try{if(wx.onShareAppMessage)wx.onShareAppMessage(sharePayload);}catch(e){}
 try{if(wx.onShareTimeline)wx.onShareTimeline(sharePayload);}catch(e){}
 function shareResult(){try{if(wx.shareAppMessage)wx.shareAppMessage(sharePayload());else toast('请点击右上角转发给好友');}catch(e){toast('请点击右上角转发给好友');}}
 // 好友挑战：从微信分享卡片进入时显示邀请
 let invite=null,lastInviteKey='';
 function readInvite(o){const q=o&&o.query||{};if(q.from!=='daily'&&q.from!=='level'&&q.from!=='ming')return;const key=JSON.stringify(q);if(key===lastInviteKey)return;lastInviteKey=key;invite={from:q.from,lv:Number(q.lv)||0,k:Number(q.k)||0,leaves:Number(q.leaves)||0,date:String(q.date||''),secs:Number(q.secs)||0};}
 function toast(t){try{if(wx.showToast)wx.showToast({title:t,icon:'none',duration:1800});}catch(e){}}
 // ---------- TapTap H5 激励视频广告（玩家主动触发，H5 端无需传入 adUnitId） ----------
 let rewardedAd=null,adBusy=false,adRewardCb=null;
 function ensureRewardedAd(){
  const tapObj=typeof window!=='undefined'?window.tap:null;
  if(!tapObj||typeof tapObj.createRewardedVideoAd!=='function')return null;
  if(rewardedAd)return rewardedAd;
  try{
   rewardedAd=tapObj.createRewardedVideoAd({orientation:'portrait'});
   if(rewardedAd.onClose)rewardedAd.onClose(res=>{
    adBusy=false;syncMusic();
    const cb=adRewardCb;adRewardCb=null;
    if(res&&res.isEnded){if(typeof cb==='function')cb();}
    else toast('未完整观看视频，未发放奖励');
   });
   if(rewardedAd.onError)rewardedAd.onError(err=>{
    adBusy=false;adRewardCb=null;syncMusic();
    const code=err?Number(err.errCode!==undefined?err.errCode:err.errno):0;
    toast(code===1004||code===2004?'暂无可播放视频，请稍后再试':'视频加载失败，请稍后再试');
   });
  }catch(e){rewardedAd=null;}
  return rewardedAd;
 }
 function watchRewardedAd(onReward){
  if(adBusy)return;
  const ad=ensureRewardedAd();
  if(!ad){toast('请在 TapTap 客户端内体验视频助力');return;}
  adBusy=true;adRewardCb=onReward;
  if(bgm)try{bgm.pause();}catch(e){}
  const fail=()=>{adBusy=false;adRewardCb=null;syncMusic();toast('视频加载中，请稍后再试');};
  try{
   const p=ad.show();
   if(p&&typeof p.catch==='function'){
    p.catch(()=>{
     try{
      const lp=ad.load();
      if(lp&&typeof lp.then==='function')lp.then(()=>ad.show()).catch(fail);
      else fail();
     }catch(e){fail();}
    });
   }
  }catch(e){fail();}
 }
 function save(){const m=isMing(g);data.save=m?null:g;if(m||ming.save){ming.save=m?g:null;saveMing();}try{storage.setItem(S.KEY,JSON.stringify(data));}catch(e){toast('存档失败，请检查存储空间');}}

 // ---------- 绘图基础 ----------
 function font(size,style){return (style==='bold'||style==='serif-bold'?'bold ':'')+size+'px '+(style&&style.indexOf('serif')===0?SERIF:'sans-serif');}
 function text(s,x,y,size=16,color=pal.ink,align='left',style){ctx.fillStyle=color;ctx.font=font(size,style);ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(String(s),x,y);}
 function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();}
 function vgrad(c,y0,y1,stops){const gr=c.createLinearGradient(0,y0,0,y1);stops.forEach((s,i)=>gr.addColorStop(i/(stops.length-1),s));return gr;}
 function box(x,y,w,h,color=pal.card,r=12){ctx.fillStyle=color;rr(ctx,x,y,w,h,r);ctx.fill();}
 // 瓷面卡片：柔和投影 + 细金边
 function card(x,y,w,h,r=16){ctx.fillStyle='rgba(60,70,50,.07)';rr(ctx,x,y+4,w,h,r);ctx.fill();ctx.fillStyle=vgrad(ctx,y,y+h,['#fffefa','#fbf6ea']);rr(ctx,x,y,w,h,r);ctx.fill();ctx.strokeStyle='rgba(205,175,115,.55)';ctx.lineWidth=1;rr(ctx,x+.5,y+.5,w-1,h-1,r);ctx.stroke();}
 function leaf(c,x,y,len,angle,fill,vein){c.save();c.translate(x,y);c.rotate(angle);c.beginPath();c.moveTo(0,0);c.bezierCurveTo(len*.3,-len*.42,len*.78,-len*.3,len,0);c.bezierCurveTo(len*.78,len*.3,len*.3,len*.42,0,0);c.closePath();c.fillStyle=fill;c.fill();if(vein){c.strokeStyle=vein;c.lineWidth=Math.max(.6,len*.04);c.beginPath();c.moveTo(len*.08,0);c.lineTo(len*.9,0);c.stroke();}c.restore();}
 function leaves(x,y,n,size=9){for(let i=0;i<3;i++){const on=i<n;leaf(ctx,x+i*size*1.55,y+size*.45,size*1.35,-Math.PI/3.2,on?'#5a9b6f':'rgba(120,130,110,.25)',on?'rgba(255,255,255,.55)':null);}}

 // 离屏精灵（按当前缩放生成，避免每帧重复绘制渐变）
 const sprites={};let spriteScale=0;
 function offscreen(w,h){const c=wx.createCanvas();c.width=Math.max(1,Math.ceil(w));c.height=Math.max(1,Math.ceil(h));return c;}
 function sprite(key,w,h,draw){if(spriteScale!==scale){for(const k in sprites)delete sprites[k];spriteScale=scale;}if(!sprites[key]){try{const c=offscreen(w*scale,h*scale),cx=c.getContext('2d');cx.scale(scale,scale);draw(cx);sprites[key]=c;}catch(e){sprites[key]=null;}}return sprites[key];}
 // 玉瓷牌：按装扮区分真实材质纹理（翠玉回纹 / 汝窑开片冰裂 / 青花卷草角花）
 function tileArt(c,w,h,free,sk=tileSkin()){const r=Math.min(9,w*.18),d=Math.max(3,h*.08),fh=h-d;
  c.fillStyle='rgba(35,60,45,.22)';rr(c,1,d+2.5,w-2,fh,r);c.fill();
  c.fillStyle=vgrad(c,d,h,free?sk.base:['#8fa597','#6c8574']);rr(c,0,d,w,fh,r);c.fill();
  c.fillStyle=vgrad(c,0,fh,free?sk.face:['#cfd7c7','#b8c3b1']);rr(c,0,0,w,fh,r);c.fill();
  c.save();rr(c,1.5,1.5,w-3,fh-3,Math.max(2,r-1));c.clip();
  if(sk.id==='celadon'){
   // 汝窑天青：标志性开片冰裂纹
   c.strokeStyle=free?'rgba(95,142,135,.36)':'rgba(95,120,112,.22)';c.lineWidth=.85;
   c.beginPath();
   c.moveTo(w*.12,0);c.lineTo(w*.34,fh*.36);c.lineTo(w*.18,fh*.76);c.lineTo(w*.38,fh);
   c.moveTo(w*.34,fh*.36);c.lineTo(w*.74,fh*.28);c.lineTo(w*.94,fh*.56);
   c.moveTo(w*.74,fh*.28);c.lineTo(w*.82,0);
   c.moveTo(w*.56,fh*.62);c.lineTo(w*.74,fh*.28);c.moveTo(w*.56,fh*.62);c.lineTo(w*.92,fh*.88);
   c.stroke();
  }else if(sk.id==='blue'){
   // 青花瓷：钴蓝双框 + 四角青花缠枝角饰
   c.strokeStyle=free?'rgba(42,74,142,.62)':'rgba(70,90,126,.32)';c.lineWidth=1;
   rr(c,3.5,3.5,w-7,fh-7,Math.max(2,r-2.5));c.stroke();
   c.fillStyle=free?'rgba(42,74,142,.65)':'rgba(70,90,126,.30)';
   [[6,6,1,1],[w-6,6,-1,1],[6,fh-6,1,-1],[w-6,fh-6,-1,-1]].forEach(([px,py,sx,sy])=>{
    c.beginPath();c.arc(px+sx*1.5,py+sy*1.5,1.7,0,Math.PI*2);c.fill();
    c.beginPath();c.moveTo(px,py+sy*5.5);c.quadraticCurveTo(px+sx*2,py+sy*2,px+sx*5.5,py);c.stroke();
   });
  }else{
   // 翠玉：温润玉泽斜光 + 四角细金回纹
   c.fillStyle=free?'rgba(90,155,111,.06)':'rgba(90,120,100,.04)';
   c.beginPath();c.moveTo(0,fh*.65);c.quadraticCurveTo(w*.5,fh*.45,w,fh*.75);c.lineTo(w,fh);c.lineTo(0,fh);c.closePath();c.fill();
   c.strokeStyle=free?'rgba(195,154,74,.52)':'rgba(140,136,118,.28)';c.lineWidth=.85;
   [[4.5,4.5,1,1],[w-4.5,4.5,-1,1],[4.5,fh-4.5,1,-1],[w-4.5,fh-4.5,-1,-1]].forEach(([px,py,sx,sy])=>{
    c.beginPath();c.moveTo(px,py+sy*4);c.lineTo(px,py);c.lineTo(px+sx*4,py);c.stroke();
   });
  }
  c.restore();
  c.strokeStyle=free?sk.rim:'rgba(150,150,128,.45)';c.lineWidth=1.15;rr(c,1.3,1.3,w-2.6,fh-2.6,r-1);c.stroke();
  c.fillStyle=vgrad(c,1,fh*.44,free?['rgba(255,255,255,.82)','rgba(255,255,255,0)']:['rgba(255,255,255,.26)','rgba(255,255,255,0)']);rr(c,3,2,w-6,fh*.40,r-2);c.fill();}
 function drawTile(x,y,w,h,free){const s=sprite('tile'+tileSkin().id+(free?1:0)+'_'+w+'x'+h,w+8,h+12,c=>{c.translate(4,2);tileArt(c,w,h,free);});if(s)ctx.drawImage(s,x-4,y-2,w+8,h+12);else{box(x,y+3,w,h,'#b7bba8',7);box(x,y,w,h,free?'#fffdf5':'#b8bfad',7);}}
 function drawBackground(){const W=canvas.width,H=canvas.height;const s=sprites.bg&&sprites.bg.width===W&&sprites.bg.height===H?sprites.bg:(sprites.bg=(()=>{try{const c=offscreen(W,H),b=c.getContext('2d');
   // 暖宣纸底 + 午后斜阳暖光
   b.fillStyle=vgrad(b,0,H,['#f6eedb','#efe4cb','#e6d8b9']);b.fillRect(0,0,W,H);
   const glow=b.createRadialGradient(W*.82,H*.04,0,W*.82,H*.04,W*.88);glow.addColorStop(0,'rgba(248,224,162,.52)');glow.addColorStop(.55,'rgba(240,214,150,.18)');glow.addColorStop(1,'rgba(240,214,150,0)');b.fillStyle=glow;b.fillRect(0,0,W,H);
   const u=W/390;
   // 茶馆顶部木质花窗格纹（淡淡压在画面上沿，营造茶室空间感）
   b.save();b.strokeStyle='rgba(123,77,44,.11)';b.lineWidth=1.4*u;
   const latH=54*u;b.beginPath();b.moveTo(0,latH);b.lineTo(W,latH);b.moveTo(0,latH-8*u);b.lineTo(W,latH-8*u);
   for(let lx=0;lx<=W;lx+=48*u){b.moveTo(lx,0);b.lineTo(lx,latH-8*u);b.moveTo(lx+12*u,8*u);b.lineTo(lx+36*u,8*u);b.lineTo(lx+36*u,latH-16*u);b.lineTo(lx+12*u,latH-16*u);b.closePath();}
   b.stroke();b.restore();
   // 午后窗格斜洒光束
   b.save();const beam=b.createLinearGradient(W*.65,0,W*.15,H*.55);beam.addColorStop(0,'rgba(255,248,224,.26)');beam.addColorStop(1,'rgba(255,248,224,0)');b.fillStyle=beam;
   b.beginPath();b.moveTo(W*.48,0);b.lineTo(W*.98,0);b.lineTo(W*.42,H*.58);b.lineTo(0,H*.42);b.closePath();b.fill();b.restore();
   // 远山淡墨水彩轮廓（画面中下部透出茶室挂画韵味）
   b.save();b.fillStyle='rgba(63,138,104,.055)';b.beginPath();b.moveTo(0,H*.86);b.quadraticCurveTo(W*.22,H*.76,W*.48,H*.83);b.quadraticCurveTo(W*.76,H*.74,W,H*.82);b.lineTo(W,H);b.lineTo(0,H);b.closePath();b.fill();
   b.fillStyle='rgba(123,77,44,.045)';b.beginPath();b.moveTo(0,H*.91);b.quadraticCurveTo(W*.34,H*.84,W*.68,H*.90);b.quadraticCurveTo(W*.86,H*.86,W,H*.89);b.lineTo(W,H);b.lineTo(0,H);b.closePath();b.fill();b.restore();
   // 右上与左下水墨竹枝竹叶
   b.save();b.strokeStyle='rgba(47,107,82,.13)';b.lineWidth=2*u;b.lineCap='round';
   b.beginPath();b.moveTo(W*1.02,H*.09);b.quadraticCurveTo(W*.92,H*.14,W*.85,H*.22);b.moveTo(W*-.02,H*.88);b.quadraticCurveTo(W*.08,H*.82,W*.15,H*.75);b.stroke();b.restore();
   [[W*.88,H*.15,52,2.4],[W*.94,H*.19,44,2.8],[W*.84,H*.22,38,2.1],[W*.06,H*.83,56,-.65],[W*.12,H*.87,46,-1.1],[W*.04,H*.92,64,-.4]].forEach(([x,y,l,a])=>leaf(b,x,y,l*u,a,'rgba(47,107,82,.11)','rgba(255,250,238,.18)'));
   // 右下角淡雅青瓷茶壶与茶烟装饰剪影
   b.save();b.translate(W*.89,H*.92);b.scale(u,u);b.fillStyle='rgba(63,138,104,.09)';b.strokeStyle='rgba(63,138,104,.12)';b.lineWidth=1.6;
   b.beginPath();b.ellipse(0,8,22,16,0,0,Math.PI*2);b.fill();
   b.beginPath();b.arc(0,-8,10,Math.PI,0);b.fill();b.beginPath();b.arc(0,-18,3,0,Math.PI*2);b.fill();
   b.beginPath();b.moveTo(-20,4);b.quadraticCurveTo(-34,-2,-31,-14);b.stroke();
   b.beginPath();b.arc(21,5,9,-Math.PI*.55,Math.PI*.55);b.stroke();
   b.strokeStyle='rgba(185,138,60,.16)';b.lineWidth=1.3;
   b.beginPath();b.moveTo(-28,-20);b.bezierCurveTo(-34,-34,-20,-42,-26,-56);b.moveTo(-18,-24);b.bezierCurveTo(-24,-36,-12,-46,-18,-58);b.stroke();
   b.restore();
   // 宣纸纤维颗粒
   const rnd=(seed=>()=>((seed=(seed*16807)%2147483647)/2147483647))(42);b.fillStyle='rgba(120,100,60,.04)';for(let i=0;i<1100;i++){b.fillRect(rnd()*W,rnd()*H,1.2*u,1.2*u);}return c;}catch(e){return null;}})());
  if(s)ctx.drawImage(s,0,0);else{ctx.fillStyle=pal.bg;ctx.fillRect(0,0,W,H);}}

 // ---------- 按钮 ----------
 function buttonFace(o,label,x,y,w,h,color,badgeFill,badgeInk){const txt=o&&o.text||label,gs=o&&o.glyph?17:0,gap=gs?7:0,hasB=o&&o.badge!==undefined;ctx.font=font(15,'bold');const tw=ctx.measureText(txt).width||txt.length*15,bw=hasB?22:0;
  let cx=x+w/2-(gs+gap+tw+(hasB?6+bw:0))/2;if(gs){glyph(o.glyph,cx+gs/2,y+h/2,gs,color);cx+=gs+gap;}text(txt,cx,y+h/2,15,color,'left','bold');
  if(hasB){const bx=cx+tw+6+bw/2;ctx.fillStyle=badgeFill;ctx.beginPath();ctx.arc(bx,y+h/2,9.5,0,Math.PI*2);ctx.fill();text(o.badge,bx,y+h/2+.5,12,badgeInk,'center','bold');}}
 function button(label,x,y,w,h,fn,enabled=true,kind,o){const key=label+'@'+x+','+y,down=enabled&&pressed===key,dy=down?2:0,r=Math.min(14,h/3);
  if(!enabled){box(x,y,w,h,'#dedfd2',r);buttonFace(o,label,x,y,w,h,'#9aa196','rgba(255,255,255,.6)','#9aa196');return;}
  const light=kind==='light';
  ctx.fillStyle='rgba(30,60,45,.16)';rr(ctx,x,y+5,w,h-2,r);ctx.fill();
  ctx.fillStyle=light?'#cdbb8c':pal.jadeDark;rr(ctx,x,y+3,w,h-3,r);ctx.fill();
  ctx.fillStyle=light?vgrad(ctx,y+dy,y+h,['#fffaf0','#f1e6cc']):vgrad(ctx,y+dy,y+h-3+dy,['#4f9a77','#2f6f54']);rr(ctx,x,y+dy,w,h-3,r);ctx.fill();
  ctx.strokeStyle=light?'rgba(190,150,80,.6)':'rgba(255,255,255,.22)';ctx.lineWidth=1;rr(ctx,x+1,y+1+dy,w-2,h-5,r-1);ctx.stroke();
  buttonFace(o,label,x,y-1+dy,w,h,light?pal.ink:'#fff',light?pal.jade:'rgba(255,255,255,.92)',light?'#fff':pal.jadeDark);
  buttons.push({x,y,w,h,fn,label,key});}
 // 线描小图标（金色或按钮文字色）
 function glyph(kind,cx,cy,s,color){const c=ctx,u=s/16;c.save();c.translate(cx,cy);c.strokeStyle=['cup','grid','daily','album','medal','bulb','check','brush','share'].includes(kind)?pal.gold:color;c.fillStyle=c.strokeStyle;c.lineWidth=1.6*u;c.lineCap='round';c.lineJoin='round';const L=(pts)=>{c.beginPath();pts.forEach(([a,b],i)=>i?c.lineTo(a*u,b*u):c.moveTo(a*u,b*u));c.stroke();};
  if(kind==='grid'){[[-7,-7],[1,-7],[-7,1],[1,1]].forEach(([a,b])=>{rr(c,a*u,b*u,6*u,6*u,1.5*u);c.stroke();});}
  else if(kind==='daily'){c.beginPath();c.arc(0,0,4*u,0,Math.PI*2);c.stroke();for(let i=0;i<8;i++){const a=i*Math.PI/4;L([[Math.cos(a)*6.5,Math.sin(a)*6.5],[Math.cos(a)*8.5,Math.sin(a)*8.5]]);}}
  else if(kind==='album'){L([[0,-5],[0,7]]);L([[0,-5],[-3,-7],[-8,-7],[-8,5],[-3,5],[0,7]]);L([[0,-5],[3,-7],[8,-7],[8,5],[3,5],[0,7]]);}
  else if(kind==='medal'){L([[-4,-8],[-1,-1]]);L([[4,-8],[1,-1]]);c.beginPath();c.arc(0,3.5*u,4.5*u,0,Math.PI*2);c.stroke();}
  else if(kind==='cup'){L([[-7,-1],[7,-1]]);c.beginPath();c.moveTo(-6.5*u,-1*u);c.quadraticCurveTo(-6*u,6*u,0,6*u);c.quadraticCurveTo(6*u,6*u,6.5*u,-1*u);c.stroke();L([[-5,8],[5,8]]);c.beginPath();c.moveTo(-1*u,-4*u);c.quadraticCurveTo(-3*u,-6*u,-1*u,-8*u);c.stroke();c.beginPath();c.moveTo(2.5*u,-4*u);c.quadraticCurveTo(.5*u,-6*u,2.5*u,-8*u);c.stroke();}
  else if(kind==='undo'){c.beginPath();c.arc(1*u,1*u,6*u,Math.PI*1.05,Math.PI*2.75);c.stroke();L([[-8,-5],[-5,1],[1,-2]]);}
  else if(kind==='shuffle'){L([[-8,-5],[-3,-5],[3,5],[8,5]]);L([[-8,5],[-3,5],[3,-5],[8,-5]]);L([[5,-8],[8,-5],[5,-2]]);L([[5,2],[8,5],[5,8]]);}
  else if(kind==='bulb'){c.beginPath();c.arc(0,-2*u,5.5*u,Math.PI*.8,Math.PI*2.2);c.stroke();L([[-3,3.5],[-3,5.5],[3,5.5],[3,3.5]]);L([[-2,8],[2,8]]);}
  else if(kind==='check'){rr(c,-8*u,-8*u,16*u,16*u,3*u);c.stroke();L([[-4,0],[-1,4],[5,-4]]);}
  else if(kind==='brush'){L([[-7,7],[3,-3]]);c.beginPath();c.arc(5*u,-5*u,3.5*u,0,Math.PI*2);c.stroke();L([[-8,8],[-5,8],[-5,5]]);}
  else if(kind==='share'){L([[-7,1],[-7,7],[7,7],[7,1]]);L([[0,3],[0,-8]]);L([[-4,-4],[0,-8],[4,-4]]);}
  else if(kind==='stash'){L([[-8,0],[-8,7],[8,7],[8,0]]);L([[0,-8],[0,3]]);L([[-3.5,-.5],[0,3],[3.5,-.5]]);}
  c.restore();}
 // 朱红印章
 function seal(x,y,s,ch){ctx.save();ctx.translate(x+s/2,y+s/2);ctx.rotate(-.05);ctx.fillStyle='#b8432f';rr(ctx,-s/2,-s/2,s,s,3);ctx.fill();ctx.strokeStyle='rgba(255,240,225,.85)';ctx.lineWidth=1;rr(ctx,-s/2+2.5,-s/2+2.5,s-5,s-5,2);ctx.stroke();ctx.restore();text(ch,x+s/2,y+s/2+1,s*.56,'#fff6ea','center','serif-bold');}
 // 节气（按近年平均日期，误差约一天）
 const TERMS=[[1,6,'小寒'],[1,20,'大寒'],[2,4,'立春'],[2,19,'雨水'],[3,6,'惊蛰'],[3,21,'春分'],[4,5,'清明'],[4,20,'谷雨'],[5,6,'立夏'],[5,21,'小满'],[6,6,'芒种'],[6,21,'夏至'],[7,7,'小暑'],[7,23,'大暑'],[8,8,'立秋'],[8,23,'处暑'],[9,8,'白露'],[9,23,'秋分'],[10,8,'寒露'],[10,23,'霜降'],[11,7,'立冬'],[11,22,'小雪'],[12,7,'大雪'],[12,22,'冬至']];
 const SEASON_TEA=['新茶初焙，宜品绿茶','暑气渐盛，宜饮白茶','秋燥渐起，宜品乌龙','围炉煮茶，宜饮红茶'];
 function solarTerm(){const d=new Date(),m=d.getMonth()+1,day=d.getDate();let i=TERMS.length-1;for(let k=0;k<TERMS.length;k++){const [tm,td]=TERMS[k];if(m>tm||(m===tm&&day>=td))i=k;}const season=i>=2&&i<8?0:i>=8&&i<14?1:i>=14&&i<20?2:3;return{name:TERMS[i][2],tea:SEASON_TEA[season]};}
 let dailyCache={k:'',date:''};function todayDaily(){const k=new Date().toDateString();if(dailyCache.k!==k){try{dailyCache={k,date:C.daily().date};}catch(e){dailyCache={k,date:''};}}return dailyCache.date;}
 function ornament(cx,y,w){ctx.strokeStyle=pal.goldLine;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx-w/2,y);ctx.lineTo(cx-8,y);ctx.moveTo(cx+8,y);ctx.lineTo(cx+w/2,y);ctx.stroke();ctx.fillStyle=pal.gold;ctx.save();ctx.translate(cx,y);ctx.rotate(Math.PI/4);ctx.fillRect(-3,-3,6,6);ctx.restore();}
 function pill(x,y,label,color=pal.ink){ctx.font=font(12);const w=(ctx.measureText(label).width||label.length*12)+20;ctx.fillStyle='rgba(255,252,242,.85)';rr(ctx,x,y,w,22,11);ctx.fill();ctx.strokeStyle='rgba(205,175,115,.5)';ctx.lineWidth=1;rr(ctx,x+.5,y+.5,w-1,21,10.5);ctx.stroke();text(label,x+10,y+11.5,12,color);return w;}
 function icon(type,x,y,size,alpha=1){ctx.globalAlpha=alpha;const im=images[type];if(im&&im.ready)ctx.drawImage(im,x,y,size,size);else{text(type.slice(0,3),x+size/2,y+size/2,10,pal.ink,'center');}ctx.globalAlpha=1;}
 function confirm(content,fn){wx.showModal({title:'茶间三消',content,success:r=>{if(r.confirm)fn();}});}

 // ---------- 动画 ----------
 const fx=[];let looping=false;
 const motion=()=>!data.reduceMotion;
 function addFx(f,delay=0){if(!motion())return null;f.t0=Date.now()+delay;fx.push(f);loop();return f;}
 function loop(){if(looping)return;looping=true;raf(frame);}
 const ambient=()=>motion()&&!hidden;let lastDraw=0;
 // 有动画时每帧绘制；只剩环境动画（飘叶、光泽、警示呼吸）时约 30 帧/秒，节省电量
 function frame(){const t=Date.now();if(fx.length||t-lastDraw>=33){lastDraw=t;render();}for(let i=fx.length-1;i>=0;i--)if(t-fx[i].t0>fx[i].dur){const f=fx.splice(i,1)[0];if(f.done)f.done();}if(fx.length||ambient())raf(frame);else{looping=false;render();}}
 const prog=f=>clamp((Date.now()-f.t0)/f.dur);
 const active=k=>fx.filter(f=>f.kind===k&&Date.now()>=f.t0);
 const TX=16,TY=479,slotX=i=>TX+i*52;
 function burst(x,y,type,slots){const parts=[];for(let i=0;i<14;i++){const a=Math.PI*2*i/14+Math.random()*.3;parts.push({a,v:38+Math.random()*34,c:i%3?'#5a9b6f':'#d9b25f',s:2+Math.random()*2.2});}
  addFx({kind:'burst',dur:680,x,y,type,slots,parts});}
 // 取牌：从棋盘/暂存区飞入槽位；若凑齐三张，落位后在原槽位绽开
 function animatePick(r,type,from,before){if(!r||r.ok===false||!g.lastMove)return;const idx=g.lastMove.trayIndex;if(!Number.isInteger(idx))return;
  for(const f of fx.filter(f=>f.kind==='fly'))f.t0=-1e9;
  const view=before.slice();view.splice(idx,0,type);const to={x:slotX(Math.min(idx,6))+3,y:TY+3};
  const slots=r.matched?view.map((t,i)=>t===type?i:-1).filter(i=>i>=0).slice(0,3):null;
  addFx({kind:'fly',dur:230,type,from,to,idx,view:r.matched?view:null,done:r.matched?()=>{const cx=(slotX(slots[0])+slotX(slots[slots.length-1])+46)/2;burst(cx,TY+25,type,slots);floatText(cx,TY-14);}:null});}
 function drawFly(){for(const f of active('fly')){const p=ease.out(prog(f));const x=f.from.x+(f.to.x-f.from.x)*p,y=f.from.y+(f.to.y-f.from.y)*p-Math.sin(p*Math.PI)*28;const w=52+(40-52)*p,h=58+(45-58)*p;
  drawTile(x,y,w,h,true);icon(f.type,x+(w-w*.8)/2,y+h*.08,w*.8);}}
 function drawBurst(){for(const f of active('burst')){const p0=prog(f),c=ease.inOut(clamp(p0/.32)),p=clamp((p0-.32)/.68),e=ease.out(p);
  (f.slots||[]).forEach(i=>{const sx=slotX(i)+23,x=sx+(f.x-sx)*c,y=TY+25-6*Math.sin(c*Math.PI),s=(1-.12*c)*(1+e*.4);ctx.globalAlpha=1-p;ctx.save();ctx.translate(x,y);ctx.scale(s,s);drawTile(-20,-22,40,45,true);icon(f.type,-17,-19,34);ctx.restore();});
  if(p0<.32){ctx.globalAlpha=1;continue;}
  if(p<.25){ctx.globalAlpha=(1-p/.25)*.55;ctx.fillStyle='#fff8e2';ctx.beginPath();ctx.arc(f.x,f.y,26+40*p,0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=(1-p)*.8;ctx.strokeStyle='#e4c27a';ctx.lineWidth=3*(1-p)+.5;ctx.beginPath();ctx.arc(f.x,f.y,12+e*46,0,Math.PI*2);ctx.stroke();
  for(const q of f.parts){ctx.globalAlpha=1-p;ctx.fillStyle=q.c;ctx.beginPath();ctx.arc(f.x+Math.cos(q.a)*q.v*e,f.y+Math.sin(q.a)*q.v*e-10*e,q.s*(1-p*.5),0,Math.PI*2);ctx.fill();}
  ctx.globalAlpha=1;}}
 function confetti(){const parts=[];for(let i=0;i<34;i++)parts.push({x:20+Math.random()*350,y:-30-Math.random()*240,v:150+Math.random()*130,sw:Math.random()*Math.PI*2,r:Math.random()*Math.PI*2,vr:(Math.random()-.5)*5,l:9+Math.random()*9,c:Math.random()<.7?'#5a9b6f':'#d9b25f'});addFx({kind:'confetti',dur:2600,parts});}
 function drawConfetti(){for(const f of active('confetti')){const s=(Date.now()-f.t0)/1000,fade=1-clamp((prog(f)-.75)/.25);for(const q of f.parts){const y=q.y+q.v*s;if(y>700)continue;ctx.globalAlpha=fade;leaf(ctx,q.x+Math.sin(q.sw+s*2.4)*16,y,q.l,q.r+q.vr*s,q.c,'rgba(255,255,255,.45)');}ctx.globalAlpha=1;}}
 function tileScale(t){const f=active('shuffle')[0];if(!f)return 1;const p=clamp((Date.now()-f.t0-(t.id%9)*22)/260);return .55+.45*ease.back(p);}
 function dialogTransform(){const f=active('dialog')[0];if(!f)return{s:1,dx:0,a:1};const p=prog(f);return f.shake?{s:1,dx:Math.sin(p*Math.PI*6)*9*(1-p),a:1}:{s:.86+.14*ease.back(p),dx:0,a:clamp(p*2.5)};}

 // 环境动画：缓慢飘落的茶叶
 const DRIFT=[[40,.9,0,11,'#5a9b6f'],[120,.7,.31,9,'#c9a45a'],[205,1.05,.62,12,'#5a9b6f'],[290,.8,.15,8,'#5a9b6f'],[355,.95,.47,10,'#c9a45a'],[80,.6,.78,7,'#5a9b6f'],[250,.75,.9,9,'#5a9b6f']];
 function drawDrift(){if(!motion())return;const s=Date.now()/1000;for(const [x0,v,ph,l,c] of DRIFT){const y=((s*v*22+ph*820)%820)-60,x=x0+Math.sin(s*.55+ph*9)*24;ctx.globalAlpha=.16;leaf(ctx,x,y,l,.6+Math.sin(s*.8+ph*7)*.7,c,'rgba(255,255,255,.5)');}ctx.globalAlpha=1;}
 // 主按钮上周期掠过的一道光泽
 function shine(x,y,w,h,r){if(!motion())return;const p=(Date.now()%3600)/1200;if(p>=1)return;const bx=x-60+(w+120)*ease.inOut(p);ctx.save();rr(ctx,x,y,w,h-3,r);ctx.clip();const gr=ctx.createLinearGradient(bx-40,0,bx+40,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.5,'rgba(255,255,255,.28)');gr.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=gr;ctx.transform(1,0,-.35,1,(y+h/2)*.35,0);ctx.fillRect(bx-40,y,80,h);ctx.restore();}
 // 消除时飘起的文字（连续消除显示连消次数）
 let combo=0,lastMatchMove=-99;
 const PRAISE=['好！','妙！','漂亮！'];
 function floatText(x,y){const m=g.moves;combo=m-lastMatchMove<=3?combo+1:1;lastMatchMove=m;addFx({kind:'float',dur:950,x,y,text:combo>=2?'连消 ×'+combo:PRAISE[Math.floor(Math.random()*PRAISE.length)],big:combo>=2});}
 function drawFloat(){for(const f of active('float')){const p=prog(f),e=ease.out(p),s=.6+.4*ease.back(clamp(p*3));ctx.save();ctx.globalAlpha=1-clamp((p-.55)/.45);ctx.translate(f.x,f.y-38*e);ctx.scale(s,s);ctx.font=font(f.big?24:21,'serif-bold');ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=4;ctx.strokeStyle='rgba(255,252,240,.95)';ctx.strokeText(f.text,0,0);ctx.fillStyle=f.big?'#b5762a':'#2f6b52';ctx.fillText(f.text,0,0);ctx.restore();}ctx.globalAlpha=1;}
 // 提示：选一张最值得取的亮牌（优先凑齐槽内同款），只做标示，不改变规则与叶片评价
 function suggest(){const free=g.tiles.filter(t=>!t.removed&&C.available(g.tiles,t));if(!free.length)return null;const inTray=k=>g.tray.filter(x=>x===k).length,freeOf=k=>free.filter(t=>t.type===k).length;let best=null,score=-1;
  for(const t of free){const a=inTray(t.type),b=freeOf(t.type),sc=a*10+Math.min(b,3)*3+(a+b>=3?20:0)+t.z*.1;if(sc>score){score=sc;best=t;}}return best;}
 function useHint(){if(gift.hints<=0){perksOpen=true;render();return;}const t=suggest();if(!t)return;gift.hints--;saveGift();hintTarget={id:t.id,until:Date.now()+2800};sound('tap');loop();render();}
 const tutorialOn=()=>g&&g.kind==='level'&&!isMing(g)&&g.level===1&&!data.basicsSeen&&g.status==='playing';
 // 标示圈 + 指示针（新手引导与提示共用）
 function drawPointer(t,withPin){const x=t.x+15,y=t.y+126,ph=motion()?Math.sin(Date.now()/210):1;ctx.strokeStyle='rgba(214,166,72,'+(.6+.35*ph)+')';ctx.lineWidth=3;rr(ctx,x-3,y-3,C.W+6,C.H+6,11);ctx.stroke();
  if(!withPin)return;const b=motion()?ph*5:0;ctx.save();ctx.translate(x+C.W/2,y-14+b);ctx.fillStyle=pal.jade;ctx.strokeStyle='#fffaf0';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-12,10,Math.PI*.85,Math.PI*2.15);ctx.lineTo(0,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#fffaf0';ctx.beginPath();ctx.arc(0,-12,3.5,0,Math.PI*2);ctx.fill();ctx.restore();}
 function sheetBase(h){buttons=[];ctx.fillStyle='rgba(28,48,36,.55)';ctx.fillRect(-ox/scale,-oy/scale,canvas.width/scale,canvas.height/scale);const y=345-h/2;card(30,y,330,h,22);return y;}
 function inviteSheet(){const y=sheetBase(300),iv=invite,dailyNow=todayDaily();glyph('share',195,y+38,28,pal.gold);text('好友的挑战',195,y+76,22,pal.ink,'center','serif-bold');
  let line,label,go;
  if(iv.from==='daily'){if(iv.date===dailyNow){line=iv.secs?'好友用 '+mmss(iv.secs)+' 清完了今日挑战':'好友清完了今日挑战';label='接受挑战';}else{line='好友分享的是往日挑战，今日题目已更新';label='挑战今日题目';}go=()=>{invite=null;start(0,true);};}
  else if(iv.from==='ming'){const k=Math.min(Math.max(iv.k,1),MING_N),L=mingConf(k);line='好友攻下了名茶难关「'+L.name+'」';if(mingOpen(k)){label='挑战名茶关「'+L.name+'」';go=()=>{invite=null;start(k,false,false,true);};}else{label='从第 '+data.unlocked+' 关追上去';go=()=>{invite=null;start(data.unlocked);};text('名茶关「'+L.name+'」在通过第 '+L.unlockAt+' 关后解锁',195,y+163,11,pal.muted,'center');}}
  else{const lv=Math.min(Math.max(iv.lv,1),100);line='好友在第 '+lv+' 关拿到 '+Math.min(iv.leaves,3)+' 片叶子';if(lv<=data.unlocked){label='挑战第 '+lv+' 关';go=()=>{invite=null;start(lv);};}else{label='从第 '+data.unlocked+' 关追上去';go=()=>{invite=null;start(data.unlocked);};}}
  text(line,195,y+110,14,pal.gold,'center');if((iv.from==='level'||iv.from==='ming')&&iv.leaves>0)leaves(170,y+138,Math.min(iv.leaves,3),12);
  button(label,60,y+176,270,46,go);button('稍后再说',60,y+236,270,40,()=>{invite=null;render();},true,'light');}
 function perksSheet(){const y=sheetBase(496),t=tasksToday();glyph('check',195,y+34,26,pal.gold);text('每日茶事',195,y+66,22,pal.ink,'center','serif-bold');text('签到与小任务都能领提示 · 当前提示 '+gift.hints+' 次',195,y+92,12,pal.muted,'center');
  const done=signedToday(),filled=done?((gift.sign.streak-1)%7)+1:(gift.sign.last===yesterday()?gift.sign.streak%7:0);
  for(let i=0;i<7;i++){const cx=66+i*43,cy=y+128,on=i<filled;ctx.fillStyle=on?pal.jade:'#f3ecdc';ctx.beginPath();ctx.arc(cx,cy,17,0,Math.PI*2);ctx.fill();ctx.strokeStyle=on?pal.jadeDark:pal.goldLine;ctx.lineWidth=1.2;ctx.stroke();text('+'+SIGN[i],cx,cy+.5,12,on?'#fff':pal.gold,'center','bold');text('第'+(i+1)+'天',cx,cy+28,10,pal.muted,'center');}
  if(done)text('今日已签到 · 连续 '+gift.sign.streak+' 天',195,y+190,13,pal.green,'center','bold');else button('签到',60,y+170,270,40,signIn);
  TASKS.forEach((d,i)=>{const ry=y+236+i*48,v=Math.min(t[d.key],d.goal),ok=v>=d.goal;ctx.fillStyle='rgba(255,252,242,.9)';rr(ctx,48,ry-20,294,40,10);ctx.fill();text(d.name,62,ry,13,pal.ink);text('+1 提示',62+(ctx.measureText(d.name).width||d.name.length*13)+10,ry,11,pal.gold);
   if(t.claimed[i])text('已领取',330,ry,12,pal.muted,'right');else if(ok)button('task'+i,276,ry-15,58,30,()=>claimTask(i),true,undefined,{text:'领取'});else text(v+' / '+d.goal,330,ry,12,pal.muted,'right');});
  button('看视频领 +2 提示',60,y+382,270,40,()=>watchRewardedAd(()=>{gift.hints=Math.min(99,gift.hints+2);saveGift();sound('match');toast('已领取：提示 +2');render();}),true,undefined,{glyph:'bulb',text:'看视频领 +2 提示'});
  button('关闭',60,y+434,270,40,()=>{perksOpen=false;render();},true,'light');}
 // 启动时的健康游戏忠告
 let splashUntil=Date.now()+2200;
 function splash(){buttons=[{x:-1e4,y:-1e4,w:2e4,h:2e4,label:'splash',fn:()=>{splashUntil=0;render();}}];ctx.fillStyle='#f6f1e5';ctx.fillRect(-ox/scale,-oy/scale,canvas.width/scale,canvas.height/scale);
  medallion(195,220,56);text('茶间三消',195,322,34,pal.ink,'center','serif-bold');text('一桌好物 · 三张成组',195,356,13,pal.muted,'center');ornament(195,430,200);
  text('健康游戏忠告',195,462,14,pal.ink,'center','bold');['抵制不良游戏，拒绝盗版游戏。','注意自我保护，谨防受骗上当。','适度游戏益脑，沉迷游戏伤身。','合理安排时间，享受健康生活。'].forEach((l,i)=>text(l,195,490+i*24,12,pal.muted,'center'));}

 // ---------- 规则衔接 ----------
 function settle(){if(g.status==='won'&&!g.settled){if(isMing(g)){const k=g.level,n=C.leavesOf(g);mingNew=!ming.wins[k];ming.wins[k]=(ming.wins[k]||0)+1;ming.best[k]=Math.max(ming.best[k]||0,n);}else if(g.kind==='level'){S.recordWin(data,g.level,C.leavesOf(g),C);M.recordBadge(data,g);M.evalAll(data,C);}else if(g.daily)M.dailyProgress(data,g,{won:true});g.settled=true;}else if(g.daily)M.dailyProgress(data,g,{won:false});if(g.status!=='playing'&&!isMing(g))M.upsertHistory(data,M.historyEntry(g,C));save();}
 function feedback(result){const was=result&&result.ok!==false?'playing':g&&g.status;
  hintTarget=null;if(result&&result.matched&&tutorialOn()){data.basicsSeen=true;setTimeout(()=>toast('上手了！留意槽位，别让七格放满'),900);}if(result&&result.matched){sound('match');buzz();}else if(result&&result.ok!==false)sound('pick');settle();
  if(was==='playing'&&g.status==='won'){{const tk=tasksToday();if(g.kind==='level'){tk.wins++;if(C.leavesOf(g)===3)tk.three++;}else if(g.daily)tk.daily=1;saveGift();}winSecs=Number.isFinite(g.startedAt)?Math.max(1,Math.round((Date.now()-g.startedAt)/1000)):null;setTimeout(()=>sound('win'),260);buzz();confetti();addFx({kind:'dialog',dur:420},250);}
  else if(was==='playing'&&g.status==='failed'){setTimeout(()=>sound('fail'),200);addFx({kind:'dialog',dur:520,shake:true},180);}
  render();}
 function start(n,daily=false,retry=false,mk=false){const run=()=>{mingNew=false;if(retry&&g)g=C.replay(g);else if(daily){const d=C.daily();g=C.create('challenge',d.seed,d.layoutId);g.daily={date:d.date};}else if(mk)g=C.createLevel(n,undefined,MING_REV);else g=C.attachTask(C.createLevel(n));g.rid=Date.now()+'-'+Math.random().toString(36).slice(2,8);g.startedAt=Date.now();g.source='taptap';if(isMing(g))ming.plays[g.level]=(ming.plays[g.level]||0)+1;else if(g.kind==='level')S.level(data,g.level).plays++;else if(g.daily)M.dailyStart(data,{date:g.daily.date,seed:g.seed,layoutId:g.layoutId});screen='play';winSecs=null;fx.length=0;combo=0;lastMatchMove=-99;addFx({kind:'fade',dur:220});addFx({kind:'deal',dur:640});save();render();};if(!retry&&g&&g.status==='playing')confirm('开始新对局会替换当前未完成对局，继续吗？',run);else run();}
 function navigate(s){screen=s;page=0;fx.length=0;addFx({kind:'fade',dur:260});save();render();}

 // ---------- 画面 ----------
 // 茶席：按装扮区分真实材质（胡桃木纹+织锦 / 竹篾编织 / 紫砂砂粒）
 function tableTexture(c,x,y,w,h,r,sk){
  c.save();rr(c,x,y,w,h,r);c.clip();
  if(sk.id==='bamboo'){
   // 竹席：清晰交错竹篾编织纹理
   c.strokeStyle='rgba(148,112,50,.18)';c.lineWidth=1;
   for(let yy=y+6;yy<y+h;yy+=10){c.beginPath();c.moveTo(x,yy);c.lineTo(x+w,yy);c.stroke();}
   c.strokeStyle='rgba(164,123,59,.14)';
   for(let xx=x+12;xx<x+w;xx+=24){
    c.beginPath();c.moveTo(xx,y);c.lineTo(xx,y+h);c.stroke();
    for(let yy=y+6;yy<y+h;yy+=20){c.fillStyle='rgba(255,248,225,.22)';c.fillRect(xx-11,yy-4,22,4);}
   }
  }else if(sk.id==='zisha'){
   // 紫砂：细腻砂质矿物颗粒 + 茶盘同心水韵
   const rnd=(seed=>()=>((seed=(seed*16807)%2147483647)/2147483647))(108);
   for(let i=0;i<420;i++){
    const px=x+rnd()*w,py=y+rnd()*h,sz=.8+rnd()*1.5;
    c.fillStyle=i%3?'rgba(92,44,32,.14)':'rgba(218,182,138,.24)';
    c.fillRect(px,py,sz,sz);
   }
   c.strokeStyle='rgba(140,75,59,.10)';c.lineWidth=1.2;
   [w*.22,w*.32].forEach(rad=>{c.beginPath();c.arc(x+w/2,y+h/2,rad,0,Math.PI*2);c.stroke();});
  }else{
   // 胡桃木茶席：细密青瓷织锦菱格暗纹 + 中央淡墨茶印
   c.strokeStyle='rgba(63,118,88,.08)';c.lineWidth=.9;
   const step=22;
   for(let d=-h;d<w+h;d+=step){
    c.beginPath();c.moveTo(x+d,y);c.lineTo(x+d-h,y+h);c.moveTo(x+d,y);c.lineTo(x+d+h,y+h);c.stroke();
   }
   c.strokeStyle='rgba(185,138,60,.11)';c.lineWidth=1.2;
   c.beginPath();c.arc(x+w/2,y+h/2,Math.min(w,h)*.26,0,Math.PI*2);c.stroke();
   c.beginPath();c.arc(x+w/2,y+h/2,Math.min(w,h)*.23,0,Math.PI*2);c.stroke();
  }
  c.restore();
 }
 function tableArt(c,sk=tableSkin()){c.fillStyle='rgba(50,35,15,.24)';rr(c,13,10,364,344,20);c.fill();
  c.fillStyle=vgrad(c,2,346,sk.frame);rr(c,13,2,364,344,20);c.fill();
  // 边框木纹 / 竹节 / 紫砂质感
  c.save();rr(c,13,2,364,344,20);c.clip();
  if(sk.id==='bamboo'){
   c.strokeStyle='rgba(92,62,22,.28)';c.lineWidth=1.6;
   for(let bx=56;bx<360;bx+=58){c.beginPath();c.moveTo(bx,2);c.lineTo(bx,12);c.moveTo(bx,336);c.lineTo(bx,346);c.stroke();}
   for(let by=54;by<330;by+=58){c.beginPath();c.moveTo(13,by);c.lineTo(23,by);c.moveTo(367,by);c.lineTo(377,by);c.stroke();}
  }else if(sk.id==='zisha'){
   const rnd=(seed=>()=>((seed=(seed*16807)%2147483647)/2147483647))(77);
   for(let i=0;i<180;i++){c.fillStyle=i%2?'rgba(255,220,180,.14)':'rgba(40,15,10,.16)';c.fillRect(13+rnd()*364,2+rnd()*344,1.6,1.6);}
  }else{
   c.strokeStyle='rgba(52,28,12,.18)';c.lineWidth=1;
   for(let wy=6;wy<344;wy+=9){c.beginPath();c.moveTo(13,wy);c.quadraticCurveTo(195,wy+(wy%18?2:-2),377,wy);c.stroke();}
  }
  c.restore();
  c.strokeStyle='rgba(255,232,190,.42)';c.lineWidth=1;rr(c,13.5,2.5,363,343,20);c.stroke();
  c.fillStyle=vgrad(c,10,338,sk.felt);rr(c,20,9,350,330,14);c.fill();
  tableTexture(c,20,9,350,330,14,sk);
  const gl=c.createRadialGradient(195,140,10,195,140,240);gl.addColorStop(0,'rgba(255,255,244,.52)');gl.addColorStop(1,'rgba(255,255,244,0)');c.fillStyle=gl;rr(c,20,9,350,330,14);c.fill();
  c.fillStyle='rgba(60,40,20,.12)';rr(c,20,9,350,5,4);c.fill();
  c.strokeStyle=sk.line;c.lineWidth=1.2;rr(c,26,15,338,318,10);c.stroke();
  c.fillStyle=sk.line;[[26,15,1,1],[364,15,-1,1],[26,333,1,-1],[364,333,-1,-1]].forEach(([x,y,sx,sy])=>{c.beginPath();c.moveTo(x+sx*5,y+sy*24);c.lineTo(x+sx*5,y+sy*5);c.lineTo(x+sx*24,y+sy*5);c.stroke();c.beginPath();c.moveTo(x+sx*10,y+sy*16);c.lineTo(x+sx*10,y+sy*10);c.lineTo(x+sx*16,y+sy*10);c.stroke();c.beginPath();c.arc(x+sx*15,y+sy*15,1.6,0,Math.PI*2);c.fill();});}
 function drawTable(){const s=sprite('table'+tableSkin().id,390,360,c=>tableArt(c));if(s)ctx.drawImage(s,0,119,390,360);else{box(15,123,360,340,'#dde3d1',18);}}
 // 七格托盘：木质底座 + 内凹青瓷槽
 function drawTray(tray,hide){const warnOn=g.tray.length>=5,pulse=motion()&&warnOn?0.5+0.5*Math.sin(Date.now()/190):0;
  ctx.fillStyle='rgba(50,35,15,.2)';rr(ctx,8,TY-4,374,66,15);ctx.fill();
  ctx.fillStyle=vgrad(ctx,TY-8,TY+58,tableSkin().frame);rr(ctx,8,TY-8,374,66,15);ctx.fill();
  ctx.strokeStyle='rgba(255,232,190,.35)';ctx.lineWidth=1;rr(ctx,8.5,TY-7.5,373,65,15);ctx.stroke();
  for(let i=0;i<7;i++){const x=slotX(i),warn=i>=5&&warnOn;ctx.fillStyle=vgrad(ctx,TY,TY+51,warn?['#e8b39b','#f6dccd']:['#bfd0b9','#dde7d6']);rr(ctx,x,TY,46,51,9);ctx.fill();
   ctx.fillStyle='rgba(30,25,10,.14)';rr(ctx,x,TY,46,6,6);ctx.fill();
   if(warn&&pulse){ctx.strokeStyle='rgba(214,92,52,'+(.25+.45*pulse)+')';ctx.lineWidth=2;rr(ctx,x-1,TY-1,48,53,10);ctx.stroke();}
   if(tray[i]&&i!==hide){drawTile(x+3,TY+3,40,45,true);icon(tray[i],x+6,TY+6,34);}}}
 function header(title,sub){text(title,24,38,28,pal.ink,'left','serif-bold');text(sub,24,70,12,pal.muted);ctx.fillStyle=pal.goldLine;ctx.fillRect(24,84,28,2);}
 function medallion(x,y,r){ctx.save();ctx.fillStyle='rgba(60,70,50,.12)';ctx.beginPath();ctx.arc(x,y+3,r+3,0,Math.PI*2);ctx.fill();ctx.fillStyle=vgrad(ctx,y-r,y+r,['#e7cf8e','#b98a3c']);ctx.beginPath();ctx.arc(x,y,r+3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.clip();const im=images.__hero;if(im&&im.ready)ctx.drawImage(im,x-r*1.08,y-r*1.08,r*2.16,r*2.16);else{ctx.fillStyle='#fbf3dd';ctx.fill();leaf(ctx,x-r*.5,y+r*.2,r,-.8,'#4f9a77');}ctx.restore();}
 function home(){const sum=M.summary(data,C);text('茶间三消',24,40,34,pal.ink,'left','serif-bold');ctx.font=font(34,'serif-bold');seal(24+(ctx.measureText('茶间三消').width||136)+8,28,24,'茶');text('一桌好物 · 三张成组',26,76,13,pal.muted);ctx.fillStyle=pal.goldLine;ctx.fillRect(26,92,32,2);medallion(318,46,44);
  card(20,104,350,120);text('你的茶间旅程',40,130,14,pal.muted);text(sum.cleared,40,170,32,pal.ink,'left','serif-bold');ctx.font=font(32,'serif-bold');const w=ctx.measureText(String(sum.cleared)).width||20;text(' / 100 关',40+w,172,17,pal.muted);
  leaf(ctx,262,166,15,-Math.PI/3.2,'#5a9b6f','rgba(255,255,255,.5)');text(sum.leaves,284,170,22,pal.gold,'left','bold');ctx.font=font(22,'bold');const lw=ctx.measureText(String(sum.leaves)).width||14;text(' / 300',284+lw,172,13,pal.muted);
  const p=clamp(sum.cleared/100);box(40,198,310,8,'#ece5d2',4);if(p>0){ctx.fillStyle=vgrad(ctx,198,206,['#6fb08a','#3f8a68']);rr(ctx,40,198,Math.max(8,310*p),8,4);ctx.fill();}
  button(g&&g.status==='playing'?'继续未完对局':'挑战第 '+data.unlocked+' 关',20,248,350,54,()=>{if(g&&g.status==='playing'){screen='play';render();}else start(data.unlocked);});
  shine(20,248,350,54,14);button('选择关卡',20,318,168,50,()=>navigate('levels'),true,'light',{glyph:'grid'});button('每日挑战',202,318,168,50,()=>start(0,true),true,'light',{glyph:'daily'});button('主题图鉴',20,384,168,50,()=>navigate('album'),true,'light',{glyph:'album'});button('成就记录',202,384,168,50,()=>navigate('ach'),true,'light',{glyph:'medal'});button('牌面装扮',20,450,168,50,()=>navigate('skin'),true,'light',{glyph:'brush'});button('玩法与设置',202,450,168,50,()=>navigate('settings'),true,'light',{glyph:'cup'});
  {const td=todayDaily();if(td&&!(data.daily&&data.daily.days&&data.daily.days[td])){ctx.fillStyle='#c8553a';ctx.beginPath();ctx.arc(358,324,4.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fffaf0';ctx.lineWidth=1.5;ctx.stroke();}}
  const st=solarTerm();ornament(195,532,220);const sl=st.name+' · '+st.tea;ctx.font=font(13,'serif');const sw=(ctx.measureText(sl).width||sl.length*13)+26,sx=195-sw/2;seal(sx,551,20,st.name.slice(-1));text(sl,sx+26,561.5,13,pal.ink,'left','serif');text('100 关 · 10 个主题 · 本机自动存档 · TapTap 版 '+VERSION,195,598,11,pal.muted,'center');
  button('每日茶事',20,620,168,46,()=>{perksOpen=true;render();},true,'light',{glyph:'check'});if(perksDot()){ctx.fillStyle='#c8553a';ctx.beginPath();ctx.arc(178,626,4.5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#fffaf0';ctx.lineWidth=1.5;ctx.stroke();}
  button('分享好友',202,620,168,46,shareResult,true,'light',{glyph:'share'});}
 function mingSeal(x,y,s,t){ctx.save();ctx.translate(x+s/2,y+s/2);ctx.rotate(-.06);ctx.fillStyle='#b8432f';rr(ctx,-s/2,-s/2,s,s,3);ctx.fill();ctx.strokeStyle='rgba(255,240,225,.85)';ctx.lineWidth=Math.max(1,s/40);rr(ctx,-s/2+s*.09,-s/2+s*.09,s*.82,s*.82,2);ctx.stroke();ctx.restore();text(t[0],x+s/2,y+s*.31,s*.34,'#fff6ea','center','serif-bold');text(t[1],x+s/2,y+s*.69,s*.34,'#fff6ea','center','serif-bold');}
 function levels(){header('选择关卡','亮牌可取 · 名茶印章 '+mingCount()+' / '+MING_N);for(let i=0;i<20;i++){const n=page*20+i+1;if(n>100)break;const x=20+(i%4)*90,y=108+Math.floor(i/4)*82,r=data.levels[n],open=n<=data.unlocked;button(open?'第 '+n+' 关':'未解锁',x,y,80,48,()=>start(n),open,r&&r.wins?'light':undefined);if(r&&r.wins)leaves(x+20,y+57,r.best,8);else text(C.THEMES[C.levelConf(n).theme].name,x+40,y+63,11,pal.muted,'center');}for(let j=0;j<2;j++){const k=page*2+j+1,L=mingConf(k),x=20+j*182,y=510,open=mingOpen(k),done=mingDone(k);
   button(done?L.name:open?'名茶 · '+L.name:'第 '+L.unlockAt+' 关后解锁',x,y,168,40,()=>start(k,false,false,true),open,done?'light':undefined,{text:done?L.name:open?'名茶 · '+L.name:'名茶 · 第 '+L.unlockAt+' 关后解锁'});
   if(done){mingSeal(x+136,y+6,28,L.seal);leaves(x+8,y+16,ming.best[k]||1,6);}}
  button('上一页',20,562,110,40,()=>{page--;render();},page>0,'light');text((page+1)+' / 5',195,582,14,pal.ink,'center');button('下一页',260,562,110,40,()=>{page++;render();},page<4,'light');back();}
 function back(){button('返回首页',20,620,350,42,()=>navigate('home'),true,'light');}
 function play(){const lv=g.kind==='level',mg=isMing(g),ML=mg?mingConf(g.level):null,title=mg?'名茶关 · '+ML.name:lv?'第 '+g.level+' 关 · '+C.THEMES[C.themeOf(g)].name:'每日挑战';text(title,18,32,21,pal.ink,'left','serif-bold');button('首页',312,14,62,34,()=>navigate('home'),true,'light');const pw=pill(18,55,'已消除 '+g.matched+' / '+g.total);pill(18+pw+8,55,'步数 '+g.moves,pal.muted);button('提示 '+gift.hints,276,51,98,30,useHint,g.status==='playing','light',{glyph:'bulb',text:'提示',badge:gift.hints});
  if(g.task){text('茶单',18,98,12);g.task.targets.forEach((t,i)=>{icon(t,63+i*38,82,30,i<g.task.step?0.3:1);if(i<g.task.step)text('✓',80+i*38,96,20,pal.green);});text(g.task.step+'/3 · 可选目标',212,98,12,pal.muted);}else if(mg)text('名茶难关 · 过关可得「'+ML.seal+'」印章',18,99,13,pal.gold,'left','bold');else text('只取亮牌 · 凑齐三张 · 留意七格槽位',18,99,13,pal.muted);
  drawTable();
  const deal=active('deal')[0],dp=deal?prog(deal):1;
  const sorted=g.tiles.filter(t=>!t.removed).sort((a,b)=>a.z-b.z||a.id-b.id);
  for(const t of sorted){const x=t.x+15,y=t.y+126,free=C.available(g.tiles,t);const tk='t'+t.id;let dyDeal=0,s=tileScale(t)*(pressed===tk&&free?0.92:1),a=1;if(deal){const q=clamp((dp*640-(Math.min(t.z,6)*55+(t.id%6)*15))/220);dyDeal=-24*(1-ease.out(q));s*=.7+.3*ease.back(q);a=q;}
   if(s!==1||a!==1){ctx.save();ctx.globalAlpha=a;ctx.translate(x+26,y+29+dyDeal);ctx.scale(s,s);drawTile(-26,-29,C.W,C.H,free);icon(t.type,-22,-24,44,free?1:.45);ctx.restore();ctx.globalAlpha=1;}else{drawTile(x,y,C.W,C.H,free);icon(t.type,x+4,y+5,44,free?1:.45);}
   if(free&&g.status==='playing')buttons.push({x,y,w:C.W,h:C.H,label:'tile'+t.id,key:tk,silent:true,fn:()=>{const before=g.tray.slice(),r=C.pick(g,t.id);animatePick(r,t.type,{x,y},before);feedback(r);}});}
  {const tut=tutorialOn(),ht=hintTarget&&Date.now()<hintTarget.until?g.tiles.find(t=>t.id===hintTarget.id&&!t.removed):null;const pt=tut?suggest():ht;if(pt)drawPointer(pt,tut);}
  const fly=active('fly').slice(-1)[0],tray=fly&&fly.view?fly.view:g.tray,hide=fly?fly.idx:-1;
  drawTray(tray,hide);
  text('暂存',19,554,12,pal.muted);g.reserve.forEach((t,i)=>{const x=60+i*43;drawTile(x,535,39,40,true);icon(t,x+5,538,29);if(g.status==='playing')buttons.push({x,y:535,w:39,h:40,label:'reserve'+i,key:'r'+i,silent:true,fn:()=>{const before=g.tray.slice(),r=C.takeReserve(g,i);animatePick(r,t,{x,y:535},before);feedback(r);}});});
  button('回退 '+g.tools.undo,15,589,112,42,()=>{if(C.undo(g)){M.dropHistory(data,g.rid);sound('undo');save();render();}},!!g.tools.undo&&!!g.history.length&&g.status!=='won',undefined,{glyph:'undo',text:'回退',badge:g.tools.undo});
  button('洗牌 '+g.tools.shuffle,139,589,112,42,()=>{if(C.reshuffle(g)){sound('shuffle');addFx({kind:'shuffle',dur:480});save();render();}},!!g.tools.shuffle&&g.status==='playing',undefined,{glyph:'shuffle',text:'洗牌',badge:g.tools.shuffle});
  button('暂存 '+g.tools.stash,263,589,112,42,()=>{if(C.stash(g)){sound('stash');save();render();}},!!g.tools.stash&&g.tray.length>0&&!g.reserve.length&&g.status==='playing',undefined,{glyph:'stash',text:'暂存',badge:g.tools.stash});
  if(tutorialOn()){const m=g.tray.length?'再收两张相同的牌，就会消除':'点击亮着的牌，收进下方槽位';ctx.font=font(14,'bold');const w=(ctx.measureText(m).width||m.length*14)+28;ctx.fillStyle=pal.jade;rr(ctx,195-w/2,640,w,28,14);ctx.fill();text(m,195,654.5,14,'#fff','center','bold');}else text(g.status==='playing'?(g.tray.length>=5?'空位紧张，优先补齐槽内同款':'被盖住的牌需先移开上层'):g.status==='won'?'本局完成':'槽位已满',195,654,13,g.status==='playing'&&g.tray.length>=5?'#b0573a':pal.muted,'center');
  drawFly();drawBurst();drawFloat();
  if(g.status!=='playing'){buttons=[];const dl=active('dialog')[0];const waiting=fx.some(f=>f.kind==='dialog'&&Date.now()<f.t0);if(waiting)return;
   ctx.fillStyle='rgba(28,48,36,'+(.58*(dl?clamp(prog(dl)*2):1))+')';ctx.fillRect(-ox/scale,-oy/scale,canvas.width/scale,canvas.height/scale);drawConfetti();
   const T=dialogTransform();ctx.save();ctx.globalAlpha=T.a;ctx.translate(195+T.dx,350);ctx.scale(T.s,T.s);ctx.translate(-195,-350);
   card(30,180,330,340,22);const won=g.status==='won';
   if(won&&motion()){ctx.save();ctx.translate(195,170);ctx.rotate(Date.now()/4000);for(let i=0;i<12;i++){ctx.rotate(Math.PI/6);ctx.fillStyle='rgba(222,186,104,.22)';ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-9,-78);ctx.lineTo(9,-78);ctx.closePath();ctx.fill();}ctx.restore();}
   if(won&&mg){const q=dl?clamp(prog(dl)*1.6):1,sc=1+.8*(1-ease.out(q));ctx.save();ctx.translate(195,170);ctx.scale(sc,sc);ctx.globalAlpha*=Math.min(1,q*2);mingSeal(-30,-30,60,ML.seal);ctx.restore();}else if(won){[[-1,-.9],[0,-1.57],[1,-2.25]].forEach(([k,a])=>leaf(ctx,195+k*4,174,26,a,k?'#6fae86':'#3f8a68','rgba(255,255,255,.5)'));}
   text(won?(mg?'名茶已品 · '+ML.name:'这一桌，收拾好了'):'还差一点，再试一次',195,220,22,pal.ink,'center','serif-bold');
   if(won){const n=C.leavesOf(g);leaves(170,250,n,12);text((mg?(mingNew?'获得「'+ML.seal+'」印章 · ':'')+n+' 片叶子':'本局获得 '+n+' 片叶子')+(winSecs?' · 用时 '+mmss(winSecs):''),195,276,13,pal.gold,'center');}else text('已消除 '+g.matched+' / '+g.total,195,263,15,pal.gold,'center');
   const unlockK=won&&lv&&!mg&&g.level%10===0?g.level/10:0,showUnlock=unlockK&&!mingDone(unlockK);
   if(won&&mg){const k=g.level;if(k<MING_N&&mingOpen(k+1))button('下一道名茶 · '+mingConf(k+1).name,60,300,270,44,()=>start(k+1,false,false,true));else button('名茶印章 '+mingCount()+' / '+MING_N,60,300,270,44,()=>{navigate('levels');page=Math.floor((k-1)/2);render();},true,undefined,{glyph:'medal',text:'名茶印章 '+mingCount()+' / '+MING_N});}
   else if(showUnlock){button('名茶关已解锁 · '+mingConf(unlockK).name,60,300,270,44,()=>start(unlockK,false,false,true));shine(60,300,270,44,14);}
   else if(won&&lv&&g.level<100)button('下一关',60,300,270,44,()=>start(g.level+1));else if(g.status==='failed'&&g.tools.undo&&g.history.length)button('回退最多三步',60,300,270,44,()=>{C.undo(g);M.dropHistory(data,g.rid);sound('undo');save();render();});else if(g.status==='failed'&&!g.tools.undo&&!g.adRevived&&g.history.length)button('看视频复活（回退3步）',60,300,270,44,()=>watchRewardedAd(()=>{g.adRevived=true;g.tools.undo=1;C.undo(g);M.dropHistory(data,g.rid);sound('undo');save();toast('复活成功，已回退至安全状态');render();}),true,undefined,{glyph:'undo',text:'看视频复活（回退3步）'});else text(won?'挑战三叶，或明日再来':'思考取牌顺序，再挑战一次',195,322,14,pal.muted,'center');
   if(showUnlock&&g.level<100)button('下一关',60,360,270,44,()=>start(g.level+1),true,'light');else button('原局重试',60,360,270,44,()=>start(0,false,true),true,'light');button('返回首页',60,420,270,44,()=>navigate('home'),true,'light');if(won)button('分享战绩',60,474,270,36,shareResult,true,'light',{glyph:'share'});ctx.restore();ctx.globalAlpha=1;}}
 function album(){const list=M.CHAPTERS;const [id,label]=list[page];const th=C.THEMES[id];header('主题图鉴',label+' · '+th.name);const ls=M.chapterLevels(C,id),done=!!data.album[id];text(done?'本章图鉴已收集':'完成第 '+ls[0]+'—'+ls[ls.length-1]+' 关解锁',24,105,14);th.icons.forEach((t,i)=>{const x=24+i%5*70,y=145+Math.floor(i/5)*100;drawTile(x,y,62,78,done);icon(t,x+7,y+10,48,done?1:.2);if(!done)text('?',x+31,y+58,15,pal.muted,'center');});button('上一主题',20,432,160,44,()=>{page--;render();},page>0,'light');button('下一主题',210,432,160,44,()=>{page++;render();},page<list.length-1,'light');back();}
 function achievements(){header('成就记录','只记录你的真实主线成绩');M.achievementView(data,C).forEach((a,i)=>{const y=105+i*59;card(20,y,350,51,12);if(a.state)leaf(ctx,30,y+26,14,-Math.PI/3.2,'#5a9b6f','rgba(255,255,255,.5)');text(a.name,a.state?50:35,y+18,15,pal.ink,'left','bold');text(a.desc,a.state?50:35,y+38,10,pal.muted);text(a.state?'完成':a.progress+'/'+a.goal,350,y+24,13,a.state?pal.green:pal.muted,'right','bold');});back();}
 function settings(){header('玩法与设置','进度保存在当前设备');card(18,98,354,180,14);['点击未被遮挡的亮牌，收入七格槽位。','三张相同自动消除，槽满且未消除则失败。','回退、洗牌、暂存每局各一次。','洗牌随机重排，不保证一定能解开残局。','第 5 关起可按茶单顺序消除，收集徽章。','叶片评价取决于道具次数及槽位峰值。'].forEach((s,i)=>text(s,34,116+i*27,12));button('音效：'+(data.sound?'开':'关'),20,295,165,44,()=>{data.sound=!data.sound;save();render();},true,'light');button('背景音乐：'+(musicOn?'开':'关'),205,295,165,44,()=>{setMusic(!musicOn);render();},true,'light');button('振动：'+(data.vibrate?'开':'关'),20,548,165,44,()=>{data.vibrate=!data.vibrate;save();render();},true,'light');button('复制进度备份',20,360,350,44,()=>{try{wx.setClipboardData({data:M.makeBackup(data,S),success:()=>toast('备份已复制，请妥善保存'),fail:()=>toast('复制失败，请检查剪贴板权限')});}catch(e){toast('当前环境不支持剪贴板');}},true,'light');button('从剪贴板恢复备份',20,420,350,44,()=>{try{wx.getClipboardData({success:r=>{const p=M.parseBackup(r.data,S,C);if(!p.ok){toast(p.error||'无效备份');return;}confirm('恢复备份将替换当前进度，继续吗？',()=>{try{storage.setItem(S.KEY_BEFORE_IMPORT,JSON.stringify(data));data=p.data;g=data.save;save();navigate('home');}catch(e){toast('恢复失败');}});},fail:()=>toast('未读取到剪贴板内容')});}catch(e){toast('当前环境不支持剪贴板');}},true,'light');button('牌面与茶席装扮',20,478,350,44,()=>navigate('skin'),true,'light',{glyph:'brush'});text('免费游玩 · 视频助力为自愿选项，不强制弹出',195,535,11,pal.muted,'center');button('动态效果：'+(data.reduceMotion?'关':'开'),205,548,165,44,()=>{data.reduceMotion=!data.reduceMotion;fx.length=0;save();render();loop();},true,'light');back();}
 function skinScreen(){header('牌面与茶席','累计叶子解锁，随时切换');const lv=leavesNow();text('已获得 '+lv+' 片叶子',370,70,13,pal.gold,'right','bold');
  const cardOf=(x,y,w,h,s,cur,draw,kind)=>{const open=lv>=s.need;card(x,y,w,h,14);if(cur){ctx.strokeStyle=pal.gold;ctx.lineWidth=2.5;rr(ctx,x+1,y+1,w-2,h-2,13);ctx.stroke();}ctx.save();ctx.globalAlpha=open?1:.45;draw(x,y);ctx.restore();
   text(s.name,x+w/2,y+h-40,14,pal.ink,'center','serif-bold');text(cur?'使用中':open?'点击使用':'需 '+s.need+' 片叶子',x+w/2,y+h-18,11,cur?pal.green:open?pal.muted:'#b0573a','center',cur?'bold':undefined);
   buttons.push({x,y,w,h,label:'skin-'+s.id,key:'skin-'+s.id,fn:()=>setSkin(kind,s)});};
  text('牌面',22,112,15,pal.ink,'left','serif-bold');TILE_SKINS.forEach((s,i)=>cardOf(20+i*120,126,110,160,s,tileSkin().id===s.id,(x,y)=>{ctx.save();ctx.translate(x+29,y+18);tileArt(ctx,52,58,true,s);ctx.restore();icon('tea',x+33,y+23,44);},'tile'));
  text('茶席',22,318,15,pal.ink,'left','serif-bold');TABLE_SKINS.forEach((s,i)=>cardOf(20+i*120,332,110,160,s,tableSkin().id===s.id,(x,y)=>{ctx.fillStyle=vgrad(ctx,y+16,y+90,s.frame);rr(ctx,x+15,y+16,80,74,10);ctx.fill();ctx.fillStyle=vgrad(ctx,y+22,y+84,s.felt);rr(ctx,x+21,y+22,68,62,7);ctx.fill();tableTexture(ctx,x+21,y+22,68,62,7,s);ctx.strokeStyle=s.line;ctx.lineWidth=1;rr(ctx,x+25,y+26,60,54,5);ctx.stroke();},'table'));
  text('装扮只改变外观，不影响规则与评价',195,520,12,pal.muted,'center');back();}
 function render(){buttons=[];leavesCache=M.summary(data,C).leaves;ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;drawBackground();ctx.setTransform(scale,0,0,scale,ox,oy);drawDrift();({home,levels,play,album,ach:achievements,settings,skin:skinScreen}[screen]||home)();
  if(invite)inviteSheet();else if(perksOpen)perksSheet();
  if(splashUntil&&Date.now()<splashUntil)splash();
  const fd=active('fade')[0];if(fd){ctx.globalAlpha=1;ctx.fillStyle='rgba(246,241,229,'+((1-ease.out(prog(fd)))*.92)+')';ctx.fillRect(-ox/scale,-oy/scale,canvas.width/scale,canvas.height/scale);}}
 function resize(){const info=wx.getWindowInfo?wx.getWindowInfo():wx.getSystemInfoSync(),dpr=Math.min(info.pixelRatio||1,3);canvas.width=Math.round(info.windowWidth*dpr);canvas.height=Math.round(info.windowHeight*dpr);let top=(info.safeArea&&info.safeArea.top)||0;try{const m=wx.getMenuButtonBoundingClientRect();if(m&&m.bottom)top=Math.max(top,m.bottom+6);}catch(e){}const bottom=info.safeArea?Math.max(0,info.windowHeight-info.safeArea.bottom):0;scale=Math.min(canvas.width/390,(info.windowHeight-top-bottom)*dpr/690);ox=(canvas.width-390*scale)/2;oy=top*dpr+((info.windowHeight-top-bottom)*dpr-690*scale)/2;bootDpr=dpr;render();}

 // ---------- 触控与生命周期 ----------
 function hit(t){const x=(t.clientX*bootDpr-ox)/scale,y=(t.clientY*bootDpr-oy)/scale;return buttons.slice().reverse().find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h);}
 if(wx.onTouchStart)wx.onTouchStart(e=>{const t=e.touches&&e.touches[0]||e.changedTouches&&e.changedTouches[0];const b=t&&hit(t);const k=b&&b.key||null;if(k!==pressed){pressed=k;render();}});
 if(wx.onTouchCancel)wx.onTouchCancel(()=>{if(pressed){pressed=null;render();}});
 wx.onTouchEnd(e=>{if(!primed){primed=true;syncMusic();}const t=e.changedTouches&&e.changedTouches[0];const wasPressed=pressed;pressed=null;if(!t||busy||Date.now()-last<100){if(wasPressed)render();return;}const b=hit(t);if(b){busy=true;last=Date.now();try{if(b.key&&!b.silent)sound('tap');b.fn();}finally{busy=false;}}else if(wasPressed)render();});
 wx.onHide(()=>{hidden=true;save();for(const k in sfx)try{sfx[k].stop();}catch(e){}syncMusic();});
 wx.onShow(res=>{hidden=false;readInvite(res);syncMusic();resize();loop();});
 if(wx.onAudioInterruptionBegin)wx.onAudioInterruptionBegin(()=>{for(const k in sfx)try{sfx[k].stop();}catch(e){}if(bgm)try{bgm.pause();}catch(e){}});
 if(wx.onAudioInterruptionEnd)wx.onAudioInterruptionEnd(syncMusic);
 if(wx.onWindowResize)wx.onWindowResize(resize);

 // ---------- 资源 ----------
 const types=new Set(C.TYPES);Object.values(C.THEMES).forEach(t=>t.icons.forEach(k=>types.add(k)));
 for(const type of types){const im=wx.createImage();images[type]=im;im.onload=()=>{im.ready=true;render();};im.onerror=()=>{im.ready=false;};im.src='assets/'+type+'.png';}
 {const im=wx.createImage();images.__hero=im;im.onload=()=>{im.ready=true;render();};im.onerror=()=>{im.ready=false;};im.src='assets/hero.png';}
 try{if(wx.getLaunchOptionsSync)readInvite(wx.getLaunchOptionsSync());}catch(e){}
 const splashTimer=setTimeout(()=>{splashUntil=0;render();},2250);if(splashTimer&&splashTimer.unref)splashTimer.unref();
 resize();syncMusic();loop();
 return {render,start,navigate,get state(){return {data,g,screen,buttons,scale,ox,oy,dpr:bootDpr,fx:fx.length,gift,ming,invite,winSecs,perksOpen,splash:splashUntil,musicOn};}};
}
root.TeaTapRuntime={boot};
})(typeof globalThis!=='undefined'?globalThis:window);
