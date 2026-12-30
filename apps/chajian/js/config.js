/* 茶间三消 v0.5 · 关卡、主题与评价参数（集中配置，调难度只改这里）
 *
 * layout 每一层：[z, 列, 行, 水平偏移, 垂直偏移, 列距=51, 行距=53]，按 360×330 牌桌居中；
 *   或 {z,c,r,x,y,px,py} 绝对坐标（沿用 v0.4 的三种 108 张布局）。
 * gen 配牌参数（只在生成初局时使用，开局后不再改牌）：
 *   cap      解路径上每次选牌及即时消除处理完后，槽内未消除牌数的上限（≤5，保证三叶路线存在）
 *   maxOpen  解路径上同时“未凑齐”的牌型上限（越大越交错）
 *   pOpen    能开新组时开新组的概率（越大越交错）
 *   hold     继续凑组时优先推进最新一组的概率（越大，老组拖得越久、同款相隔越深）
 *   dig      解路径偏向“刚被翻开的牌”的程度（0~1，越大越像往深处挖）
 *   warm     开头多少张保持简单的连续三张
 * seed     每关首次进入使用的预设种子（由 tests/pick-seeds.js 按脚本策略结果挑选）
 */
(function(root){'use strict';
const themes={
 tea:{name:'经典茶点',board:'茶 点 台',icons:['tea','peach','mochi','rice','berry','dango','bamboo','orange','flower','cookie']},
 fruit:{name:'水果摊',chapter:1,board:'水 果 摊',icons:['watermelon','banana','grape','citrus','pear','cherry','pineapple','kiwi','blueberry','coconut']},
 snack:{name:'零食铺',chapter:2,board:'零 食 铺',icons:['popcorn','donut','popsicle','chips','lollipop','candy','cone','pudding','chocolate','biscuit']},
 goods:{name:'生活百货',chapter:3,board:'生 活 百 货',icons:['umbrella','headphones','camera','sneaker','clock','key','book','bulb','scissors','backpack']}
};
const names={tea:'青茶',peach:'蜜桃',mochi:'花糕',rice:'饭团',berry:'草莓',dango:'团子',bamboo:'竹叶',orange:'蜜橘',flower:'小花',cookie:'曲奇',
 watermelon:'西瓜',banana:'香蕉',grape:'葡萄',citrus:'橙片',pear:'梨',cherry:'樱桃',pineapple:'菠萝',kiwi:'猕猴桃',blueberry:'蓝莓',coconut:'椰子',
 popcorn:'爆米花',donut:'甜甜圈',popsicle:'棒冰',chips:'薯片',lollipop:'棒棒糖',candy:'糖果',cone:'甜筒',pudding:'布丁',chocolate:'巧克力',biscuit:'饼干',
 umbrella:'雨伞',headphones:'耳机',camera:'相机',sneaker:'运动鞋',clock:'闹钟',key:'钥匙',book:'书本',bulb:'灯泡',scissors:'剪刀',backpack:'背包'};
/* 三叶评价：一叶=通关；二叶=通关且道具≤1；三叶=零道具，且每次选牌及即时消除处理完后槽内未消除的牌最多5张（全程最高值，撤回不降低）。 */
const leaves={twoMaxTools:1,threeMaxTools:0,threeMaxPeak:5};
/* v0.4 的三种 108 张布局（绝对坐标） */
const L0=[{z:0,c:6,r:5,x:27,y:39},{z:1,c:6,r:4,x:22,y:66},{z:2,c:5,r:4,x:52,y:39},{z:3,c:4,r:4,x:77,y:67},{z:4,c:4,r:3,x:76,y:94},{z:5,c:3,r:2,x:102,y:120}];
const L1=[];for(const [z,rows,x1,x2,y] of [[0,5,12,190,39],[1,4,18,184,64],[2,4,24,178,40],[3,3,20,182,90],[4,2,25,177,117]]){L1.push({z,c:3,r:rows,x:x1,y,py:49},{z,c:3,r:rows,x:x2,y,py:49});}
const L2=[{z:0,c:6,r:6,x:27,y:30,py:48},{z:1,c:6,r:4,x:27,y:70,py:48},{z:2,c:4,r:6,x:78,y:30,py:48},{z:3,c:4,r:3,x:78,y:100,py:48},{z:4,c:3,r:4,x:103,y:78,py:48}];
/* v0.5 新增：左右两座窄顶高塔（TWIN）、顶部加一道横跨两侧的“桥”（BRIDGE）；
   v0.5.1 新增：一侧窄顶、一侧宽顶的不对称双塔（TWINH），用来填补宽布局与窄布局之间的难度空档 */
const side=dx=>[[0,3,5,dx],[1,3,4,dx],[2,2,4,dx],[3,3,3,dx],[4,2,3,dx]];
const TWIN=[...side(-89),...side(89),[5,2,2,-89],[5,2,2,89]];
const BRIDGE=[...side(-89),...side(89),[5,4,2]];
const sideM=dx=>[[0,3,5,dx],[1,3,4,dx],[2,3,4,dx],[3,3,3,dx],[4,2,3,dx]];
const TWINH=[...side(-89),[5,2,2,-89],...sideM(89)];
const TWINH2=[...sideM(-89),...side(89),[5,2,2,89]];
const NAMED={L0,L1,L2,TWIN,BRIDGE,TWINH,TWINH2};
/* ===== 关卡生成修订（rev）=====
 * 同一关卡的同局码和存档，必须由“生成它的那一版配置”来重现。因此：
 *   - 已发布/已流出的修订一律冻结，不再修改其中任何布局、gen、种子；
 *   - 想调难度时，复制一份新修订并把 currentRev 指向它，同局码与新存档会带上新修订号。
 * rev 1 = v0.5.0 候选版原始配置（同局码前缀 L3-），逐字保留；
 * rev 2 = v0.5.1 调整后的配置（同局码前缀 L3R2-）。 */
const REV1=Object.freeze([
 {n:1,tiles:18,kinds:4,theme:'fruit',seed:56539061,goal:'学会选亮牌、三张成组和七格限制',
  layout:[[0,4,3],[1,3,2]],gen:{cap:5,maxOpen:1,pOpen:0,hold:0,dig:0,warm:18}},
 {n:2,tiles:36,kinds:5,theme:'fruit',seed:56563180,goal:'两组同款交错出现，留意下一层',
  layout:[[0,5,4],[1,4,3],[2,2,2]],gen:{cap:5,maxOpen:2,pOpen:.25,hold:.15,dig:.2,warm:6}},
 {n:3,tiles:54,kinds:6,theme:'fruit',seed:387234512,goal:'优先补齐槽内已有的同款',
  layout:[[0,6,4],[1,5,3],[2,4,2],[3,3,1],[4,2,2]],gen:{cap:5,maxOpen:2,pOpen:.6,hold:.4,dig:.3,warm:3}},
 {n:4,tiles:72,kinds:7,theme:'fruit',seed:295707430,goal:'往深处找同款，提前规划空位',
  layout:[[0,6,5],[1,5,4],[2,4,3],[3,3,2],[4,2,2]],gen:{cap:5,maxOpen:3,pOpen:.55,hold:.5,dig:.45,warm:3}},
 {n:5,tiles:90,kinds:8,theme:'snack',seed:1309825103,goal:'两侧高塔压住中间，先看清遮挡关系',
  layout:[[0,6,5],[1,2,4,-77],[1,2,4,77],[2,4,4],[3,2,3,-77],[3,2,3,77],[4,4,2,0,-26],[5,4,2,0,26]],gen:{cap:5,maxOpen:2,pOpen:.5,hold:.5,dig:.5,warm:3}},
 {n:6,tiles:108,kinds:8,theme:'snack',seed:922246061,goal:'第一次铺满整桌，前段先熟悉节奏',
  layout:TWIN,gen:{cap:5,maxOpen:3,pOpen:.65,hold:.65,dig:.3,warm:6}},
 {n:7,tiles:108,kinds:9,theme:'snack',seed:148209276,goal:'多组同款交错，跟着线索找',
  layout:L2,gen:{cap:5,maxOpen:4,pOpen:.9,hold:.9,dig:0,warm:6}},
 {n:8,tiles:108,kinds:10,theme:'snack',seed:682839511,goal:'种类更多，想清楚何时开新种类',
  layout:L0,gen:{cap:5,maxOpen:2,pOpen:.5,hold:.5,dig:.5,warm:6}},
 {n:9,tiles:108,kinds:10,theme:'goods',seed:296211477,goal:'左右两区各有同款，取舍先拿哪边',
  layout:TWIN,gen:{cap:5,maxOpen:3,pOpen:.6,hold:.6,dig:.5,warm:3}},
 {n:10,tiles:108,kinds:10,theme:'goods',seed:3667936053,goal:'部分同款埋得更深，耐心往下挖',
  layout:L0,gen:{cap:5,maxOpen:3,pOpen:.7,hold:.7,dig:.3,warm:0}},
 {n:11,tiles:108,kinds:10,theme:'goods',seed:2324074211,goal:'空位更紧，道具要留在关键时刻',
  layout:BRIDGE,gen:{cap:5,maxOpen:4,pOpen:.75,hold:.75,dig:.2,warm:0}},
 {n:12,tiles:108,kinds:10,theme:'goods',seed:682678011,goal:'综合挑战：多看几步再出手',
  layout:BRIDGE,gen:{cap:5,maxOpen:4,pOpen:.9,hold:.9,dig:.6,warm:0}}
]);
/* rev 2：当前版本使用。以后调难度请新建 rev 3，不要改这里。 */
const REV2=[
 {n:1,tiles:18,kinds:4,theme:'fruit',seed:56539061,goal:'学会选亮牌、三张成组和七格限制',
  layout:[[0,4,3],[1,3,2]],gen:{cap:5,maxOpen:1,pOpen:0,hold:0,dig:0,warm:18}},
 {n:2,tiles:36,kinds:5,theme:'fruit',seed:56563180,goal:'两组同款交错出现，留意下一层',
  layout:[[0,5,4],[1,4,3],[2,2,2]],gen:{cap:5,maxOpen:2,pOpen:.25,hold:.15,dig:.2,warm:6}},
 {n:3,tiles:54,kinds:6,theme:'fruit',seed:387234512,goal:'优先补齐槽内已有的同款',
  layout:[[0,6,4],[1,5,3],[2,4,2],[3,3,1],[4,2,2]],gen:{cap:5,maxOpen:2,pOpen:.6,hold:.4,dig:.3,warm:3}},
 {n:4,tiles:72,kinds:7,theme:'fruit',seed:295707430,goal:'往深处找同款，提前规划空位',
  layout:[[0,6,5],[1,5,4],[2,4,3],[3,3,2],[4,2,2]],gen:{cap:5,maxOpen:3,pOpen:.55,hold:.5,dig:.45,warm:3}},
 {n:5,tiles:90,kinds:8,theme:'snack',seed:56442513,goal:'两侧高塔压住中间，先看清遮挡关系',
  layout:[[0,6,5],[1,2,4,-77],[1,2,4,77],[2,4,4],[3,2,3,-77],[3,2,3,77],[4,4,2,0,-26],[5,4,2,0,26]],gen:{cap:5,maxOpen:2,pOpen:.3,hold:.3,dig:.2,warm:15}},
 {n:6,tiles:108,kinds:8,theme:'snack',seed:1162056725,goal:'第一次铺满整桌，前段先熟悉节奏',
  layout:TWIN,gen:{cap:5,maxOpen:3,pOpen:.65,hold:.65,dig:.3,warm:6}},
 {n:7,tiles:108,kinds:9,theme:'snack',seed:1013620963,goal:'多组同款交错，跟着线索找',
  layout:L2,gen:{cap:5,maxOpen:3,pOpen:.7,hold:.7,dig:.3,warm:6}},
 {n:8,tiles:108,kinds:10,theme:'snack',seed:3964418229,goal:'种类更多，想清楚何时开新种类',
  layout:L2,gen:{cap:5,maxOpen:4,pOpen:.9,hold:.9,dig:0,warm:3}},
 {n:9,tiles:108,kinds:10,theme:'goods',seed:682767232,goal:'左右两区各有同款，取舍先拿哪边',
  layout:TWINH,gen:{cap:5,maxOpen:2,pOpen:.5,hold:.5,dig:.3,warm:3}},
 {n:10,tiles:108,kinds:10,theme:'goods',seed:1788844650,goal:'部分同款埋得更深，耐心往下挖',
  layout:TWINH2,gen:{cap:5,maxOpen:3,pOpen:.8,hold:.8,dig:.5,warm:0}},
 {n:11,tiles:108,kinds:10,theme:'goods',seed:2654057964,goal:'空位更紧，道具要留在关键时刻',
  layout:TWINH,gen:{cap:5,maxOpen:4,pOpen:.9,hold:.9,dig:.6,warm:0}},
 {n:12,tiles:108,kinds:10,theme:'goods',seed:3667986311,goal:'综合挑战：多看几步再出手',
  layout:BRIDGE,gen:{cap:5,maxOpen:3,pOpen:.7,hold:.7,dig:.3,warm:0}}
];
Object.freeze(REV2);

/* rev3：百关挑战。前三章的数字与主题不重排，旧图鉴和旧关号含义保留。 */
const chapters=[
 {id:'fruit',name:'水果摊',start:1,end:4},{id:'snack',name:'零食铺',start:5,end:8},{id:'goods',name:'生活百货',start:9,end:12},
 {id:'pets',name:'萌宠小屋',start:13,end:25},{id:'sea',name:'海洋奇遇',start:26,end:38},{id:'plants',name:'花草庭院',start:39,end:51},
 {id:'stationery',name:'文具工坊',start:52,end:64},{id:'toys',name:'玩具乐园',start:65,end:76},{id:'travel',name:'旅行手记',start:77,end:88},{id:'vehicles',name:'交通世界',start:89,end:100}
];
const newThemes={
 pets:['cat','dog','rabbit','hamster','turtle','parrot','goldfish','hedgehog','paw','petbowl'],
 sea:['whale','dolphin','octopus','crab','seahorse','jellyfish','starfish','shell','coral','ray'],
 plants:['cactus','sunflower','tulip','clover','fern','mushroom','acorn','maple','pinecone','sprout'],
 stationery:['pencil','pen','eraser','ruler','notebook','paintbrush','palette','paperclip','stapler','envelope'],
 toys:['teddy','robot','kite','ball','yoyo','blocks','pinwheel','rockinghorse','drum','puzzle'],
 travel:['suitcase','passport','compass','globe','tent','mountain','binoculars','lighthouse','campfire','postcard'],
 vehicles:['car','bus','train','bicycle','airplane','helicopter','sailboat','rocket','scooter','tractor']
};
const newNames=[['猫咪','小狗','兔子','仓鼠','乌龟','鹦鹉','金鱼','刺猬','爪印','宠物碗'],['鲸鱼','海豚','章鱼','螃蟹','海马','水母','海星','贝壳','珊瑚','鳐鱼'],['仙人掌','向日葵','郁金香','四叶草','蕨叶','蘑菇','橡果','枫叶','松果','嫩芽'],['铅笔','钢笔','橡皮','尺子','笔记本','画笔','调色盘','回形针','订书机','信封'],['泰迪熊','机器人','风筝','皮球','悠悠球','积木','风车','木马','小鼓','拼图'],['行李箱','护照','指南针','地球仪','帐篷','山峰','望远镜','灯塔','篝火','明信片'],['汽车','巴士','火车','自行车','飞机','直升机','帆船','火箭','滑板车','拖拉机']];
Object.entries(newThemes).forEach(([id,icons],i)=>{const ch=chapters.find(c=>c.id===id);themes[id]={name:ch.name,chapter:i+4,board:ch.name,icons};icons.forEach((k,j)=>names[k]=newNames[i][j]);});
const rect=(z,c,r,x,y,px=51,py=48)=>({z,c,r,x,y,px,py});
const ring=(z,c,r,x,y)=>{const out=[];for(let row=0;row<r;row++)for(let col=0;col<c;col++)if(row===0||row===r-1||col===0||col===c-1)out.push(rect(z,1,1,x+col*51,y+row*48));return out;};
const families={
 nest:{name:'层叠花心',purpose:'从窄顶向四周展开，先解放槽内同款所在的下层',layout:[rect(0,6,6,27,25),rect(1,5,5,52,49),rect(2,4,4,78,73),rect(3,4,4,78,97),rect(4,3,3,103,121),rect(5,3,2,103,145)]},
 funnel:{name:'收束漏斗',purpose:'窄顶下的同款不同时暴露，开新种类前预留空间',layout:[rect(0,6,6,27,25),rect(1,6,5,27,49),rect(2,5,4,52,73),rect(3,4,3,78,97),rect(4,3,2,103,121),rect(5,2,2,129,145)]},
 cross:{name:'十字交错',purpose:'横向与纵向的压层不同，比较两条解锁路线',layout:[rect(0,6,6,27,25),rect(1,4,6,78,25),rect(2,6,3,27,97),rect(3,4,3,78,73),rect(4,4,3,66,97),rect(5,3,2,103,121)]},
 ring:{name:'环形花窗',purpose:'同款分散在环边，释放一个缺口会连带开放两侧',layout:[...ring(0,6,6,27,25),...ring(1,6,6,27,31),...ring(2,5,5,52,49),...ring(3,5,5,52,55),...ring(4,4,4,78,73),...ring(5,4,4,78,79),...ring(6,4,4,78,85)]},
 stair:{name:'斜向阶梯',purpose:'沿边缘下探与先清高层会开放不同的牌，规划下一组',layout:Array.from({length:6},(_,z)=>rect(z,3,6,27+z*32,20+(z%2)*10,51,46))},
 hourglass:{name:'沙漏双翼',purpose:'中部狭窄、上下宽阔，先选择要解开的翼部',layout:[rect(0,6,5,27,49),rect(1,6,4,27,73),rect(2,3,6,103,25),rect(3,2,6,129,25),rect(4,4,3,78,73),rect(5,4,3,78,121)]},
 terrace:{name:'横向梯田',purpose:'多条水平边逐层开放，同款在不同深度交错',layout:[rect(0,6,4,27,49),rect(1,6,4,27,73),rect(2,6,4,27,97),rect(3,6,3,27,121),rect(4,6,2,27,145),rect(5,6,1,27,169)]},
 gate:{name:'双塔连桥',purpose:'两侧的解牌路线在桥面相连，跨区补齐比单侧深挖更稳',layout:[rect(0,3,5,15,49),rect(0,3,5,191,49),rect(1,3,4,15,73),rect(1,3,4,191,73),rect(2,2,4,40,73),rect(2,2,4,191,73),rect(3,3,3,15,97),rect(3,3,3,191,97),rect(4,4,2,78,121),rect(5,4,3,78,97)]},
 twin:{name:'双区取舍',purpose:'左右两塔各藏同款，清一边前先比较另一边的补齐机会',layout:TWIN},
 bridge:{name:'桥上桥下',purpose:'先开桥面或整理两侧会改变可选牌，保持槽内种类克制',layout:BRIDGE}
};
const familyOrder=['twin','cross','ring','funnel','hourglass','stair','nest','gate','terrace','bridge'];
function rev3Level(n){
 const chapter=chapters.find(c=>n>=c.start&&n<=c.end),at=n-chapter.start,last=n===chapter.end;
 if(n<=3){const g=JSON.parse(JSON.stringify(REV2[n-1]));g.seed=(Math.imul(n,2654435761)^0x734EA1)>>>0;g.family='tutorial';g.role=n===1?'教学':'过渡';g.design=n===1?'先理解亮牌、三消和七格限制':'槽内已有同款先补齐，再观察将要露出的牌';if(n===3)g.gen={cap:5,maxOpen:3,pOpen:.72,hold:.65,dig:.3,warm:3};return g;}
 if(n===4){const g=JSON.parse(JSON.stringify(REV2[3]));g.seed=94103725;g.gen={cap:5,maxOpen:3,pOpen:.8,hold:.7,dig:.4,warm:0};g.family='tutorial';g.role='章节挑战';g.goal='想好下一组，再开新种类';g.design='第一次取消连续三张的热身，检验下探与空位规划';return g;}
 const breath=n>=13&&(at===0||at===6),tier=n<=12?0:n<=30?1:n<=60?2:n<=90?3:4;
 // 轮换真正不同的遮挡结构；章节入口与中途安排缓和。最后一关固定桥接压层。
 const fid=n===100?'bridge':familyOrder[(n*3+Math.floor(n/7))%familyOrder.length],f=families[fid];
 let kinds=n<=6?8:n<=12?9:tier===1?(breath?8:9):breath?9:10;if(last&&n>=8)kinds=10;
 const pressure=last?1:breath?-.6:0,op=Math.min(.96,.72+tier*.045+pressure*.06);
 return {n,tiles:108,kinds,theme:chapter.id,seed:(Math.imul(n,2654435761)^Math.imul(chapter.start,2246822519)^0x734EA1)>>>0,
 family:fid,role:last?'章节挑战':(breath||n===6)?'缓和':'进阶',goal:(last?'章节挑战 · ':(breath||n===6)?'换个节奏 · ':'')+f.name,
 design:f.purpose+(last?'；本章综合检验':n===6?'；横向宽边带来的节奏缓和':breath?'；减少交错，恢复观察节奏':'；观察新开放的牌再决定下一张'),
 layout:f.layout,gen:{cap:5,maxOpen:n<=6?3:breath?3:4,pOpen:op,hold:Math.min(.94,.65+tier*.06+pressure*.06),dig:Math.round((.15+(n%5)*.12)*100)/100,warm:breath?6:0}};
}
const levels=Object.freeze(Array.from({length:100},(_,i)=>rev3Level(i+1)));

/* 名茶关：每通过 10 关解锁一道的高难度关卡，共 10 道。
 * 使用独立修订号 90，主线 1~100 关（rev 3）完全不变；名茶关的成绩与进行中的局不写入主存档，备份格式与网页版一致。
 * 难度来源：更高的交错与下探参数（pOpen/hold/dig），第 4 道起在牌桌中央多压 2~3 层“茶盖”（126 张，第 8 道 144 张）。
 * 仍由 digOrder/assignTypes 生成，每关都有解，且 cap=5 保证三叶路线存在。种子按机器人试玩胜率挑选，逐道变难。 */
const MING_REV=90;
const MING_TEAS=[['西湖龙井','龙井'],['碧螺春','碧螺'],['黄山毛峰','毛峰'],['庐山云雾','云雾'],['六安瓜片','瓜片'],['君山银针','银针'],['信阳毛尖','毛尖'],['武夷岩茶','岩茶'],['安溪铁观音','观音'],['祁门红茶','祁红']];
const MING_FAMILY=['nest','funnel','cross','hourglass','stair','terrace','ring','gate','twin','bridge'];
const MING_SEEDS=[3424309228,3519495686,1970856553,1182995950,168709095,20925585,2532623216,2283206759,2378380953,3861491930];
const specZ=s=>Array.isArray(s)?s[0]:s.z,specN=s=>Array.isArray(s)?s[1]*s[2]:s.c*s.r;
function mingLid(base,extra){const t=Math.max.apply(null,base.map(specZ))+1;if(!extra)return base;
 if(extra===18)return base.concat([rect(t,3,3,103,88),rect(t+1,3,3,128,112)]);
 return base.concat([rect(t,4,3,78,88),rect(t+1,4,3,103,112),rect(t+2,4,3,78,136)]);}
function mingLevel(k){const layout=mingLid(families[MING_FAMILY[k-1]].layout,k<=3?0:k===8?36:18);
 return {n:k,tiles:layout.reduce((a,s)=>a+specN(s),0),kinds:10,theme:'tea',seed:MING_SEEDS[k-1],name:MING_TEAS[k-1][0],seal:MING_TEAS[k-1][1],unlockAt:k*10,
  family:MING_FAMILY[k-1],role:'名茶关',goal:'名茶关 · '+MING_TEAS[k-1][0],design:families[MING_FAMILY[k-1]].purpose+'；名茶关：交错更深'+(k>3?'，中央多压茶盖':''),
  layout,gen:{cap:5,maxOpen:4,pOpen:Math.round((.86+k*.01)*100)/100,hold:Math.round((.82+k*.012)*100)/100,dig:Math.round((.42+k*.04)*100)/100,warm:0}};}
const ming=Object.freeze(Array.from({length:10},(_,i)=>mingLevel(i+1)));

const revisions=Object.freeze({1:REV1,2:REV2,3:levels,[MING_REV]:ming}),currentRev=3;
const api={themes,names,leaves,levels,revisions,currentRev,chapters,families,layouts:NAMED,board:{w:360,h:330,tileW:52,tileH:58},ming:{rev:MING_REV,levels:ming}};
root.TeaConfig=api;if(typeof module!=='undefined')module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
