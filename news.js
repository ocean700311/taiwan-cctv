'use strict';
/* 新聞線索：官方通報、地震、衛星雲團變化；電腦版另外有新聞標題與衛星熱點。先判斷哪條值得追，再排序 */
const NEWS=new Map();let nSeen=null,nBusy=false,nLast=0;
// [分數,類別,字詞]：越突然、越可能有傷亡的越前面
const SUDDEN=[[95,'爆炸',/(?<!資訊|知識|人口|訊息)爆炸(?!頭|性|力)|氣爆|爆裂/],[94,'槍擊',/槍擊|開槍|槍殺|槍響/],[94,'持刀攻擊',/砍人|砍傷|砍死|隨機攻擊|持刀|刺傷|刺死/],[94,'挾持',/挾持|劫持/],[93,'重大事故',/墜機|出軌|沉船|翻船|列車.{0,6}撞/],[90,'火警',/火警|失火|(?<!最)大火(?!車|鍋|雞|力|箭|候|腿)|火燒(?!肉|餅)|起火(?!鍋|車|雞|腿)|惡火|林火|森林火災|(?<!預防|嚴防|慎防)火災(?!險|保險)/],[88,'坍塌落石',/坍塌|倒塌|崩塌|坍方|落石|土石流|天坑|塌陷/],[84,'受困失聯',/受困|失聯|溺水|溺斃|墜谷|墜樓|搜救/],[82,'外洩中毒',/(?<!個資|資料|機密|資訊|情報|影片|名單|試題|考題|密碼|內容|文件|照片)外洩|毒氣|(?<!電腦|手機)中毒(?!品|販|梟|駕|蟲|蛇|蜂)|(?<!強|文|美|老|淨|深|進|優|惡|轉|弱|硬|簡|活|催|量|變|理)化學(?!系|家|獎|課|反應|效應|老師|博士|考)/],[78,'車禍',/車禍|追撞|連環撞|翻車|翻覆|自撞|對撞|撞死|酒駕.{0,4}撞|拖撞/],[72,'淹水',/淹水|積水(?!稻|田|庫|果|域)|溢堤|潰堤/],[66,'停電停水',/停電(?!動|影|視|梯|競|池)|停水(?!果|泥|產)/],[60,'道路中斷',/封閉|中斷|封路|交通管制/]];
const OLD=/判刑|法官(?!.{0,8}(?:砍|刺|撞|槍|挾持|受傷|送醫))|(?:法院|地院|高院|檢方|檢察官)(?:判|認|裁|駁|撤|審|不)|判決|改判|輕判|重判|判他|判她|被判|敗訴|勝訴|上訴|出庭|無罪|有罪|求刑|緩刑|賠償|賠[\d,一二三四五六七八九十百千]+(?:多|餘)?[萬元億]|求償|國賠|理賠|詐保|起訴|一審|二審|三審|定讞|判賠|羈押|交保|開庭|回顧|周年|週年|演練|演習|呼籲|專家|如何|詐|統計|去年|前年|宣導|研判是舊|遊戲|電影|股|獎|聖誕|跨年|登場|園遊會/;
// 後續、評論、人物報導：不是現場正在發生，往後放也不自動錄影
const FOLLOW=/強化(?!玻璃)|將設|將推|研擬|推動|防範|預防|政策|預算|探視|慰問|籲|保障|保險|補助|修法|究責|檢討|家屬|告別|頭七|生前|暴言|發聲|私下|曝光|真相|內幕|網戰|身分|背景|後續|隔天|隔日|落網|聲押|羈押|獲准|送辦|移送|起訴|判刑|複驗|尋獲|獲救|落幕|送醫不治|脫離(?:呼吸器|險境|危險)|(?:搶救|治療|住院|昏迷|失聯|失蹤)[\d一二三四五六七八九十兩]+(?:多)?(?:天|日|週|周|個?月)|出院|回應|道歉|懲處|批|質詢/;
const FAM={爆炸:'火',火警:'火',外洩中毒:'火'};
const CAPV={地震:92,海嘯:99,土石流:86,大規模崩塌:86,淹水:78,颱風:90,降雨:72,雷雨:80,鐵路事故:88,高鐵事故:90,道路封閉:62,停電:64,停水:40,行動電話中斷:50,市話通訊中斷:45,林火:88,火災:90,疏散避難:92,國家級:95,空襲:99,輻射:97,低溫:48,強風:46,濃霧:44,高溫:46,水庫放流:30,河川高水位:74,傳染病:40,停班停課:85,開設:55,枯旱:30,水位:60,藍色警戒:30,空氣品質:35,交通:50};
const TAG={o:'官方通報',d:'消防局 119 案件，狀況待查證',m:'媒體報導，待查證',s:'衛星判讀，待查證',r:'高速公路局即時事件',b:'警廣路況，待查證',h:'Google 搜尋趨勢，待查證',p:'PTT 貼文，待查證',q:'中央氣象署地震報告',e:'歐洲地震中心自動測報，等氣象署確認'};
const ago=t=>{const m=Math.round((Date.now()-t)/6e4);return m<1?'剛剛':m<60?m+' 分鐘前':m<1440?Math.round(m/60)+' 小時前':Math.round(m/1440)+' 天前'};
const cityList=()=>PLACES.filter(p=>p[5]===3).map(p=>p[0]);
// 從文字找地點：要有縣市、鄉鎮，或三個字以上的地名才算，避免亂猜
function whereIs(t){const r=places(t).filter(p=>p.z===3||p.z===1||norm(p.n).length>=3||p.k.length>=3);return r[0]||null}
const toSpot=(p)=>({n:p.n,c:p.c||'',t:p.t||'',x:p.x,y:p.y,z:p.z??3,label:p.label});
// 消防局跨縣市支援時，地址會寫成「桃園市新北市林口區」：以後面那個縣市為準。寫國道幾公里的，直接對到那個里程
function fdAt(a){const L=cityList(),has=t=>L.find(c=>norm(t).startsWith(norm(c)));let t=a.addr,c=a.city;for(let o;(o=has(t))&&has(t.slice(o.length));)t=t.slice(o.length);c=has(t)||c;
  const k=t.match(/(\d+(?:\.\d+)?)\s*(?:公里|[Kk])/),n=t.match(/(?:國道|國)\s*([0-9一二三四五六八十]+)\s*號?/),W={一:1,二:2,三:3,四:4,五:5,六:6,八:8,十:10},R=/五楊/.test(t)?'國道1號五股楊梅':n?`國道${W[n[1]]||n[1]}號`:/中山高/.test(t)?'國道1號':/北二高|福爾摩沙高/.test(t)?'國道3號':'';
  return{t,c,m:k&&R?mileAt(R,+k[1]):null}}
function put(o){const a=NEWS.get(o.id),n={...a,...o,first:a?.first||Date.now()};
  // 反覆追同一件事：出動變多、狀態改變、更多媒體報導，都記下來
  if(a){const t=[];let big=false;
    if(o.n>a.n){t.push(`出動從 ${a.n} 隊增加到 ${o.n} 隊`);big=o.n-a.n>=2}
    if(o.st&&a.st&&o.st!==a.st)t.push(`狀態從「${a.st}」變成「${o.st}」`);
    if(o.media>a.media){t.push(`報導從 ${a.media} 家增加到 ${o.media} 家`);big=true}
    if(t.length){const u={t:Date.now(),s:t.join('，')},had=o.log||a.log||[];n.log=had.at(-1)?.s===u.s?had:[...had,u].slice(-8);n.up=u.t;if(big)n.big=u.t}
    else if(!o.log?.length)n.log=a.log}
  NEWS.set(o.id,n)}

/* 官方：中央氣象署警特報。放在隔離框裡讀，只收文字 */
function warn(){return new Promise(r=>{
  const f=el('iframe',{hidden:true});f.setAttribute('sandbox','allow-scripts');let done=false;
  const end=()=>{if(done)return;done=true;removeEventListener('message',got);f.remove();r()};
  const got=e=>{if(e.source!==f.contentWindow)return;const cs=cityList();
    for(const[k,v]of Object.entries(e.data?.w||{})){for(const c of Array.isArray(v)?v.map(x=>x?.C||x):[v?.C]){
      if(!c||typeof c.title!=='string')continue;const txt=String(c.content||'').replace(/<[^>]*>/g,' ').replace(/&\w+;/g,' '),at=Date.parse(String(c.issued).replace(/\//g,'-').replace(' ','T')+':00+08:00')||Date.now(),end_=Date.parse(String(c.validto||'').replace(/\//g,'-').replace(' ','T')+':00+08:00');
      if(end_&&end_<Date.now())continue;
      const hit=cs.filter(x=>norm(txt).includes(x)||norm(txt).includes(norm(x))),v_=capScore(c.title);
      put({id:'W'+k+c.issued,kind:'o',score:v_+Math.min(12,hit.length),title:c.title,at,src:'中央氣象署',url:'https://www.cwa.gov.tw/V8/C/P/Warning/'+(/^W\d+$/.test(k)?k:'FIFOWS')+'.html',why:hit.length?`影響 ${hit.length} 個縣市`:'全台留意',text:txt.replace(/^\s*發布時間[^\n]*\n/,'').trim().slice(0,150),cities:hit})}}
    end()};
  addEventListener('message',got);setTimeout(end,12000);
  f.srcdoc='<meta charset="utf-8"><script src="https://www.cwa.gov.tw/Data/js/warn/Warning_Content.js?_='+Math.floor(Date.now()/12e4)+'"><\/script><script>var o={};try{o=JSON.parse(JSON.stringify(WarnContent))}catch(e){}parent.postMessage({w:o},"*")<\/script>';
  document.body.append(f)})}
const capScore=t=>{for(const[k,v]of Object.entries(CAPV))if(t.includes(k))return v;return 40};

/* 地震：氣象署地震報告（電腦版每 20 秒查）＋歐洲地震中心即時推送，誰先到先亮；氣象署一公布就換成官方數字 */
let eqOn=false;
const eqScore=(m,lv=0)=>m>=6||lv>=6?99:m>=5.5||lv>=5?94:m>=5?84:lv>=4||m>=4.5?74:62;
const eqSpot=(x,y)=>{let b=null,d=1e9;for(const p of PLACES){if(p[5]!==1)continue;const k=km({x,y},{x:p[3],y:p[4]});if(k<d){d=k;b=p}}return{d,s:{n:b[0],c:b[1],t:b[0],x:b[3],y:b[4],z:1}}};
function eqPut(a){for(const o of NEWS.values())if(o.id[0]==='E'&&Math.abs(o.at-a.at)<3e5)o.low=true;
  const{d,s}=eqSpot(a.x,a.y);put({id:'Q'+a.id,kind:'q',score:eqScore(a.m,a.lv),title:`${a.where}規模 ${a.m.toFixed(1)} 地震`,at:a.at,src:'中央氣象署',url:'https://www.cwa.gov.tw/V8/C/E/index.html',why:`${a.top?`最大震度 ${a.lvt}（${a.top}），`:''}深度 ${a.deep}`,text:`震央離${s.c}${s.n} ${dist(d)}，發生後 ${Math.max(1,Math.round((a.pub-a.at)/6e4))} 分鐘公布`,place:s,eq:{x:a.x,y:a.y,m:a.m},sudden:a.m>=5.5||a.lv>=5,q:'地震 '+a.where})}
function eqLive(){let ws;try{ws=new WebSocket('wss://www.seismicportal.eu/standing_order/websocket')}catch{return}
  ws.onopen=()=>eqOn=true;ws.onclose=()=>{eqOn=false;setTimeout(eqLive,15e3)};
  ws.onmessage=e=>{try{const p=JSON.parse(e.data).data.properties,at=Date.parse(p.time);if(!(p.lat>21&&p.lat<26.5&&p.lon>119&&p.lon<123.5&&p.mag>=3.5)||Date.now()-at>36e5)return;
    const same=[...NEWS.values()].some(o=>o.id[0]==='Q'&&Math.abs(o.at-at)<3e5),{d,s}=eqSpot(p.lon,p.lat);
    put({id:'E'+p.unid,kind:'e',low:same,score:eqScore(p.mag),title:`${s.c}${s.n}附近規模 ${p.mag.toFixed(1)} 地震`,at,src:'EMSC-CSEM SeismicPortal',url:'https://www.seismicportal.eu/',why:`深度 ${Math.round(Math.abs(p.depth))} 公里，離${s.n} ${dist(d)}。初步數字會再修正`,place:s,eq:{x:p.lon,y:p.lat,m:p.mag},sudden:p.mag>=5.5,q:'地震 '+s.c});alertNew();paint()}catch{}}}
/* 消防案件、防災通報、衛星熱點：雲端每 10 分鐘查一次；電腦版自己每分鐘查，開啟時再補上雲端記得的過去 24 小時 */
const CLOUD='https://raw.githubusercontent.com/ocean700311/taiwan-cctv/data/news.json';let cloudAt=0;
const grabJ=async u=>{try{const r=await fetch(u,{cache:'no-store'});return r.ok?await r.json():null}catch{return null}};
async function relay(){
  const L=await Promise.all([LOCAL?grabJ('/api/news'):null,!LOCAL||nTurn===0?grabJ(CLOUD+'?t='+Math.floor(Date.now()/12e4)):null]);if(L[1])cloudAt=L[1].at;for(const x of[L[1],L[0]])for(const k in x?.src||{})SRCT[k]=Math.max(SRCT[k]||0,x.src[k]);
  const d={cap:[],news:[],fire:[],fd:[],road:[],hot:[],ptt:[],rail:[],quake:[]};for(const x of[L[1],L[0]])if(x)for(const k in d)d[k].push(...x[k]||[]);
  for(const a of d.fd){const f=fdAt(a),r=places(f.t),p=r.find(p=>p.z===4&&p.c===f.c&&p.t&&norm(f.t).includes(norm(p.t)))||r.find(p=>p.z===1&&p.c===f.c)||r.find(p=>p.z===3&&norm(p.n)===norm(f.c))||null,no=/誤|謊/.test(a.sub),end=/返隊|完成|歸隊|離開/.test(a.st),now=Date.now()-a.at<36e5;
    put({id:'D'+a.id,kind:'d',score:(no?15:a.kind==='火災'?70:74)+(a.n>=20?22:a.n>=10?16:a.n>=5?10:a.n>=3?4:a.n?-12:0)-(/雜草|廢棄物/.test(a.sub)?15:0)-(end?10:0),low:no,title:`${f.t}${a.kind}${a.sub?`（${a.sub}）`:''}`,at:a.at,src:a.city+'政府消防局',url:a.url,
      why:!a.n?`${a.city}消防局沒有公布出動幾隊${a.st?'。目前：'+a.st:''}`:`出動 ${a.n} 隊，${no?'消防局註記是誤報':a.n>=10?'規模很大':a.n>=5?'規模大':a.n>=3?'多隊出動，留意後續':'規模小，先觀察'}${a.st?'。目前：'+a.st:''}`,log:a.log?.length>=(NEWS.get('D'+a.id)?.log?.length||0)?a.log:NEWS.get('D'+a.id)?.log,n:a.n,st:a.st,place:a.x?{n:p?.n||a.city,c:a.city,t:p?.t||'',x:a.x,y:a.y,z:4}:f.m?{n:f.t.slice(3),c:f.m.county,t:f.m.town,x:f.m.x,y:f.m.y,z:4}:p&&toSpot(p),sudden:a.n>=5&&now&&!end&&!no,q:f.t.slice(3)+a.kind})}
  for(const a of (d.cap||[]).sort((a,b)=>a.at-b.at)){if(/氣象署/.test(a.by)&&!/海嘯/.test(a.title))continue; // 警特報已直接讀氣象署
    const road=a.title==='道路封閉';if(!road&&Date.now()-a.at>864e5)continue;
    const p=whereIs(a.text);put({id:'N'+(road||a.title==='水庫放流'?a.title+(p?p.n:a.id):a.id),kind:'o',score:capScore(a.title)-(road&&Date.now()-a.at>864e5?30:0),title:a.title+(p?'：'+p.n:''),at:a.at,src:a.by,url:a.url,why:a.title==='水庫放流'?'下游河邊不要靠近':road&&Date.now()-a.at>864e5?'封閉中，已經好幾天':'官方已發布',text:a.text.slice(0,150),place:p&&toSpot(p),sudden:/地震|海嘯|火災|林火|土石流|鐵路事故|高鐵事故|疏散/.test(a.title)})}
  roads(d.road,L[0]);d.quake.forEach(eqPut);
  for(const a of d.rail){const p=whereIs(a.sec);put({id:'L'+a.id,kind:'o',score:/中斷|停駛|出軌|撞|死傷|不通/.test(a.why+a.text)?86:62,title:`臺鐵 ${a.sec} ${a.why}`.slice(0,60),at:a.at,src:'國營臺灣鐵路公司',url:'https://www.railway.gov.tw/tra-tip-web/tip/tip007/tip711/blockList',why:a.text||'臺鐵公告行車受影響',place:p&&toSpot(p),q:'臺鐵 '+a.sec})}
  for(const a of d.hot){if(Date.now()-a.at>864e5)continue;const s=SUDDEN.find(x=>x[2].test(a.title)),p=s&&whereIs(a.title); // 搜尋熱度：突發字眼才進「全部」
    put({id:'T'+a.id,kind:'h',quiet:!s||OLD.test(a.title),score:(s?62:40)+Math.min(14,Math.log10(a.n+1)*4),title:a.title,at:a.at,src:'Google 搜尋趨勢',url:'https://trends.google.com/trending?geo=TW',why:`約 ${a.n.toLocaleString()} 人以上正在搜尋`,q:a.title,place:p&&toSpot(p)})}
  for(const a of d.ptt){if(Date.now()-a.at>6*36e5||/^\s*(Re|Fw):/i.test(a.title))continue;const s=SUDDEN.find(x=>x[2].test(a.title)),big=/\[爆卦\]/.test(a.title);if((!s&&!big)||OLD.test(a.title))continue;const p=whereIs(a.title);
    put({id:'B'+a.id,kind:'p',quiet:!(s&&p),score:s&&p?64:48,title:a.title,at:a.at,src:'PTT',url:a.url,why:'網友剛貼出，還沒有人確認',q:p?p.n+(s?s[1]:''):a.title.replace(/\[.*?\]/g,''),place:p&&toSpot(p)})}
  for(const k of[...NEWS.keys()])if(k[0]==='M')NEWS.get(k).old=1;
  const G=[];
  for(const a of d.news||[]){
    if(Date.now()-a.at>6*36e5||OLD.test(a.title))continue;const s=SUDDEN.find(x=>x[2].test(a.title));if(!s)continue;
    const p=whereIs(a.title)||whereIs(a.text||'');if(!p)continue;
    const g=G.find(g=>(g.s===s||(FAM[g.s[1]]&&FAM[g.s[1]]===FAM[s[1]]))&&(km(g.p,p)<6||(g.p.c===p.c&&(g.p.z===3||p.z===3))));
    if(g){g.l.push(a);if(s[0]>g.s[0])g.s=s;if(p.z!==3&&g.p.z===3)g.p=p}else G.push({s,p,l:[a]})}
  for(const g of G){g.l.sort((a,b)=>b.at-a.at);const by=[...new Set(g.l.map(a=>a.by))],old=g.l.at(-1),fresh=Date.now()-old.at<36e5,main=g.l.find(a=>!FOLLOW.test(a.title)),t=main||g.l[0];
    put({id:'M'+(FAM[g.s[1]]||g.s[1])+g.p.c+(g.p.z===3?'':g.p.t||g.p.n)+TW(old.at).slice(0,10),kind:'m',score:g.s[0]+(by.length>1?4:0)+(fresh?6:-8)-(main?0:35),title:t.title,at:t.at,src:by.slice(0,4).join('、'),url:t.url,why:`${main?'':'後續報導，'}${g.s[1]}，${by.length>1?by.length+' 家媒體都在報':'目前 1 家媒體報導'}${fresh?'，1 小時內新出現':''}`,media:by.length,main:!!main,born:old.at,place:toSpot(g.p),sudden:g.s[0]>=78&&fresh&&!!main,q:g.p.n+g.s[1]})}
  for(const a of d.fire||[]){const v=PLACES.filter(p=>p[5]===2).map(p=>[km(a,{x:p[3],y:p[4]}),p]).sort((x,y)=>x[0]-y[0])[0];if(v[0]>4)continue;
    put({id:'F'+a.id,kind:'s',score:a.known?20:52+Math.min(20,a.frp),title:`${v[1][1]}${v[1][2]}${v[1][0]}附近有熱點`,at:a.at,src:'NASA 衛星',url:'https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@'+a.x.toFixed(2)+','+a.y.toFixed(2)+',11z',why:a.known?'前幾天也有，多半是工廠':'前 7 天沒出現過，可能是火災、燒田或工廠',place:{n:v[1][0],c:v[1][1],t:v[1][2],x:a.x,y:a.y,z:2},low:a.known})}
}

/* 國道事件和警廣路況：用路名＋公里數對到最近的鏡頭，比文字猜地點準 */
const DIR={南:'南向',北:'北向',東:'東向',西:'西向',雙:'雙向'};
const mileAt=(road,k)=>{let b=null,m=3;for(const c of C){if(c.k>1||!c.mile||!c.road.startsWith(road)||(road.endsWith('號')&&c.k))continue;const v=c.mile.match(/(\d+)K\+(\d+)/);if(!v)continue;const d=Math.abs(+v[1]+v[2]/1000-k);if(d<m){m=d;b=c}}return b};
function roads(l,live){
  const F=l.filter(a=>a.by==='f'),on=new Set((live?.road||[]).map(a=>a.id));
  for(const a of l){const age=Date.now()-a.at,police=a.by==='p';if(live?.src?.['國道即時事件']&&!police&&!on.has(a.id))a.st='已排除';
    const old=NEWS.get('R'+a.id),big=a.bad||/火燒|危險|災害/.test(a.kind)||/全部|全線/.test(a.im||'');
    if(!old&&(a.st||age>(big?6:2)*36e5))continue; // 已經處理完、或很久以前的小事故不列
    const twin=police&&a.km!=null&&F.find(b=>b.road===a.road&&b.dir===a.dir&&b.km!=null&&Math.abs(b.km-a.km)<=3&&Math.abs(b.at-a.at)<36e5);
    if(twin){twin.note=a.text;continue}
    const c=a.km!=null&&a.road?mileAt(a.road,a.km):null,g=a.x?{x:a.x,y:a.y}:c&&{x:c.x,y:c.y},w=g?null:whereIs(a.area+a.text),near=g&&(c||nearCams(g,1)[0]?.[1]);
    const at=a.road?`${a.road}${a.up?'高架':''}${DIR[a.dir]||''}${a.km!=null?` ${+a.km.toFixed(1)} 公里`:''}`:a.area,clean=s=>s.replace(/[.．]+/g,'，').replace(/^(南下|北上|東行|西行|雙向)?(在[\d，]+公里)?，?/,'').replace(/，+/g,'，').slice(0,70);
    const seg=a.text.split(/[.．，,]/).filter(s=>s.length>3)[0]||a.text,title=(a.road?at:(a.area+seg).slice(0,24))+(a.road||!/事故|火/.test(seg)?a.kind==='路況'?'狀況':a.kind:'');
    put({id:'R'+a.id,kind:police?'b':'r',score:(big?82:a.km!=null||g?58:50)+(/全部|全線/.test(a.im||'')?6:0)-(a.st?30:0),title,at:a.at,src:police?'警察廣播電臺'+(a.src?'（'+a.src+'通報）':''):'交通部高速公路局',url:police?'https://rtr.pbs.gov.tw/':'https://1968.freeway.gov.tw/',st:a.st,big_:big,
      why:police?clean(a.text)||a.kind:[a.sec,a.im].filter(Boolean).join('，')+(a.st?'。'+a.st:''),text:a.note?'警廣補充：'+clean(a.note):police&&a.st?a.st:'',place:g?{n:at||near?.town||'事故地點',c:near?.county||'',t:near?.town||'',x:g.x,y:g.y,z:4}:w&&toSpot(w),sudden:big&&age<36e5&&!a.st,q:`${a.road||''} ${a.km!=null?Math.round(a.km)+'公里':a.road?'':(w?.n||'')} ${a.kind==='路況'?'':a.kind}`.trim()})}
  for(const a of F)if(a.note&&NEWS.has('R'+a.id))NEWS.get('R'+a.id).text='警廣補充：'+a.note.replace(/[.．]+/g,'，').slice(0,90)}

/* 衛星雲團：同一個地方，雲頂一小時內突然變冷＝雲長很快，可能有雷雨 */
const inkOf=(z,x,y,layer,time,set)=>new Promise(r=>{const i=new Image();i.crossOrigin='anonymous';i.onload=()=>{const k=el('canvas',{width:256,height:256}),g=k.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);r(g.getImageData(0,0,256,256).data)};i.onerror=()=>r(null);i.src=`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/${layer}/default/${time}/${set}/${z}/${y}/${x}.png`});
const pxy=(lon,lat,z=6)=>{const n=2**z,s=Math.sin(lat*Math.PI/180);return[(lon+180)/360*n,(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n]};
const B13=new Map(),SSTC=new Map();for(const[M,L]of[[B13,CMAP.b13],[SSTC,CMAP.sst]])for(const[c,v]of L)M.set(c,v);
const rd=(d,M,x,y)=>{if(!d||x<0||y<0||x>255||y>255)return null;const i=(y*256+x)*4;return d[i+3]<200?null:M.get(d[i]<<16|d[i+1]<<8|d[i+2])??null};
const mid=(d,x,y)=>{const a=[];for(let i=-3;i<4;i++)for(let j=-3;j<4;j++){const v=rd(d,B13,x+i,y+j);if(v!=null)a.push(v)}return a.length<30?null:a.sort((p,q)=>p-q)[a.length>>1]};
function cool(now,was){ // 每個鄉鎮取周圍一片（約 15 公里）的中間值，避免少數混色像素誤判
  const out={};for(const p of PLACES){if(p[5]!==1)continue;const[X,Y]=pxy(p[3],p[4]),x=Math.floor((X-53)*256),y=Math.floor((Y-27)*256),a=mid(now,x,y),b=mid(was,x,y);
    if(a!=null&&b!=null&&a<=-32&&b-a>=16)(out[p[1]]??=[]).push([p,a,b-a])}
  return out}
async function cloud(){
  const f=t=>inkOf(6,53,27,'Himawari_AHI_Band13_Clean_Infrared',new Date(t).toISOString().slice(0,19)+'Z','GoogleMapsCompatible_Level6');
  let t=flat()-24e5,now=null;for(let k=0;k<9&&!now;k++,now||(t-=6e5))now=await f(t);if(!now)return;
  const was=await f(t-36e5);if(!was)return;$('#nSky').textContent='衛星雲溫檢查到 '+satTime(t);
  for(const k of[...NEWS.keys()])if(k[0]==='K')NEWS.delete(k);
  for(const[c,l]of Object.entries(cool(now,was))){l.sort((a,b)=>a[1]-b[1]);const[p,a,d]=l[0];
    put({id:'K'+c+TW(t).slice(0,13),kind:'s',score:74+Math.min(14,d/3),title:`${c}上空雲團快速變強`,at:t,src:'向日葵衛星（NASA 提供）',url:'https://www.cwa.gov.tw/V8/C/W/OBS_Sat.html',why:`${l.length} 個鄉鎮上空，雲頂 1 小時降溫最多 ${Math.round(d)} 度，可能有雷雨`,place:{n:p[0],c:p[1],t:p[0],x:p[3],y:p[4],z:1}})}}

/* 衛星海溫：跟往年同一天的平均比 */
const SEAS=[['北部外海',121.3,122.6,25.45,26.3],['東部外海',122,123.4,22.6,24.4],['臺灣海峽',118.9,119.9,23.7,24.7],['南部外海',119.4,121.2,20.9,21.7]];
let sstDay='',sstL=null;
async function sst(){
  const day=n=>new Date(Date.now()-n*864e5).toISOString().slice(0,10),tiles=t=>Promise.all([[53,27],[53,28]].map(([x,y])=>inkOf(6,x,y,'GHRSST_L4_MUR25_Sea_Surface_Temperature_Anomalies',t,'GoogleMapsCompatible_Level6')));
  let now=null,k=1;for(;k<6;k++){now=await tiles(day(k));if(now[0])break}if(!now||!now[0])return;sstDay=day(k);const was=await tiles(day(k+30));
  const avg=(T,[,a,b,c,d])=>{let s=0,n=0;for(let lo=a;lo<=b;lo+=.05)for(let la=c;la<=d;la+=.05){const[X,Y]=pxy(lo,la);if(Math.floor(X)!==53)continue;const v=rd(T[Math.floor(Y)-27],SSTC,Math.floor((X%1)*256),Math.floor((Y%1)*256));if(v!=null){s+=v;n++}}return n>20?s/n:null};
  const r=SEAS.map(z=>[z[0],avg(now,z),avg(was,z)]).filter(z=>z[1]!=null),sg=v=>(v>=0?'高 ':'低 ')+Math.abs(v).toFixed(1)+' 度';
  $('#nSea').replaceChildren(...r.map(([n,v,o])=>{const d=el('div');d.append(el('b',{textContent:n}),el('span',{textContent:'比往年平均'+sg(v),className:v>=1.5?'hot':v<=-1.5?'cold':''}),el('small',{textContent:o==null?'':`30 天前${sg(o)}`}));return d}));
  $('#nSeaT').textContent=`衛星海溫，${sstDay.slice(5).replace('-','/')} 的資料`;$('#nClimate').hidden=!r.length;
  for(const[n,v,o]of r)if(Math.abs(v)>=2)put({id:'S'+n+sstDay,kind:'s',score:50+Math.min(20,Math.abs(v)*5),title:`${n}海溫比往年平均${sg(v)}`,at:Date.parse(sstDay+'T12:00:00Z'),src:'NASA 衛星海溫',url:'https://worldview.earthdata.nasa.gov/',why:'差距超過 2 度，值得問氣象、漁業單位'+(o!=null&&Math.abs(v)>Math.abs(o)?'，而且比 30 天前更明顯':'')})}
$('#nSeaMap').onclick=()=>{const b=$('#nSeaMap');if(sstL){sstL.remove();sstL=null;b.textContent='在地圖上看';return}
  sstL=L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR25_Sea_Surface_Temperature_Anomalies/default/${sstDay}/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png`,{maxNativeZoom:6,maxZoom:18,opacity:.6,attribution:'海溫：NASA GIBS'}).addTo(map);b.textContent='收起海溫圖';wallClose();home();if(innerWidth<=820)newsPane(false)};

/* 畫面 */
function newsPane(open){if(open){unit(false);tab('news');paint()}else if(innerWidth<=820)tab('map')}
function act(o,p){$('#q').value=o.q||p.n+(o.kind==='m'?'':/特報|警報|地震/.test(o.title)?o.title.replace(/.*?(\S+(特報|警報))$/,'$1'):'');opts=[];spot(p,true,'news')}
// 分類：突發、天氣水情、道路交通
const CATS=[['','全部'],['e','突發'],['w','天氣水情'],['t','道路交通'],['h','熱議']];let nCat='';const nOpen=new Set();
/* 只留有新聞價值、又新的：小火警、例行特報、後續報導、幾小時前的舊消息、慢半拍的來源都不列 */
function worth(o){const h=(Date.now()-o.at)/36e5;if(o.low)return false;switch(o.id[0]){
  case'D':return!(o.n&&o.n<3)&&!/返隊|完成|歸隊|離開/.test(o.st||'')&&h<(o.n>=5?4:1.5);
  case'R':return!o.st&&h<2&&(o.big_||/死|傷|翻覆|起火|火燒|全部車道/.test(o.why+o.text));
  case'L':return h<3;
  case'M':return!!o.main&&h<3&&Date.now()-o.born<5*36e5;
  case'N':return h<4&&/海嘯|火災|林火|土石流|崩塌|鐵路事故|高鐵事故|疏散|停電|停班|淹水|輻射|空襲|國家級/.test(o.title);
  case'W':return h<12&&o.score>=72;
  case'Q':case'E':return h<(o.eq.m>=5.5?24:6);
  case'T':return h<4;case'B':return h<2}return false}
const catOf=o=>/^[TB]/.test(o.id)?'h':/^[RL]/.test(o.id)?/火|災害/.test(o.title)?'e':'t':/^[DMQE]/.test(o.id)||/停電|停水|通訊|火|爆|土石流|崩塌/.test(o.title)?'e':/^[WKS]/.test(o.id)||/特報|雨|水|颱風|風|溫|霧|停班|枯旱|空氣/.test(o.title.split('：')[0])?'w':/道路|鐵路|高鐵|交通/.test(o.title)?'t':'e';
/* 現場小圖：離事件最近的鏡頭，每 10 秒換一張，只抓一格就斷線，不佔機關頻寬 */
const SHOT=new Map();
function shotOf(o,M=SHOT){let s=M.get(o.id);if(!s||!s.L.length&&Date.now()-s.at>3e5){const L=nearCams(o.place).filter(([,c])=>['img','snap'].includes(c.mode)).slice(0,6),n=el('button',{type:'button',className:'shot wait'});n.append(el('canvas'),el('span',{textContent:'正在找最近的鏡頭…'}));n.onclick=()=>act(o,o.place);s={n,L,i:0,at:0};M.set(o.id,s)}return s.L.length?s.n:null}
const shotTx=s=>{if(s.c)s.n.querySelector('span').textContent=s.n.closest('.lead')?`最近的鏡頭：${s.c.name.split(/[,(（]/)[0]}，${s.c.ap?'約 ':''}${dist(s.d)}`:dist(s.d)+'外'};
// many：同時試幾支，先有畫面的先用
async function shotGo(s,many=1){s.run=1;const T=(s.c&&many===1?[[s.d,s.c]]:s.L.slice(s.i,s.i+many)).map(([d,c],j)=>{const i=el('img',{alt:''});s.n.append(i);i.src=c.url+(c.url.includes('?')?'&':'?')+'t='+Date.now();return{d,c,i,j}});
  let w=null;for(let k=0;k<45&&!w;k++){await sleep(200);w=T.find(t=>t.i.naturalWidth>1)}
  if(w){for(let k=0;k<20&&!w.i.complete&&(w.c.mode==='snap'||k<2);k++)await sleep(200); // 等照片整張載完再畫，不然會是黑的
    const i=w.i,k=s.n.querySelector('canvas');k.width=i.naturalWidth;k.height=i.naturalHeight;k.getContext('2d').drawImage(i,0,0);s.n.classList.remove('wait');s.n.setAttribute('aria-label','看附近畫面');s.d=w.d;s.c=w.c;shotTx(s);s.at=Date.now();s.good=1}
  else if(!s.good){s.c=null;s.at=Date.now();if((s.i+=many)>=s.L.length){s.L=[];s.n.remove()}}else s.at=Date.now()-8000;
  for(const t of T){t.i.src='data:,';t.i.remove()}s.run=0}
setInterval(()=>{if(document.hidden||cur&&innerWidth<=820)return;for(const s of[...SHOT.values(),...RSH.values()])if(!s.run&&s.L.length&&s.n.isConnected&&s.n.getClientRects().length&&Date.now()-s.at>1e4)shotGo(s)},700);
function card(o,lead,pic){
  const lv=o.s>=80?'hi':o.s>=60?'mid':'',li=el('li',{className:lv+(lead?' lead':'')}),fresh=o.up&&Date.now()-o.up<18e5,[tag,wait]=TAG[o.kind].split('，'),top=el('div',{className:'ct'}),bar=el('div',{className:'ca'}),mo=el('div',{className:'mo'});
  if(fresh||(Date.now()-o.first<9e5&&nSeen&&!nSeen.has(o.id)))li.classList.add('new');
  if(lv)top.append(el('em',{className:'lv',textContent:lv==='hi'?'優先追':'留意'}));
  top.append(el('em',{textContent:tag}));if(wait)top.append(wait);top.append(el('time',{textContent:ago(o.at)}));
  if(o.place&&!nearCams(o.place).length)top.append('附近沒有公開鏡頭');
  const tx=el('div',{className:'tx'}),im=pic&&shotOf(o);if(im){li.append(im);if(!lead)li.classList.add('side')}li.append(tx);tx.append(top,el('h3',{textContent:seg(o.title)}),el('p',{textContent:o.why}));if(fresh)tx.append(el('p',{className:'upd',textContent:'有新進展：'+o.log.at(-1).s}));
  const sec=(t,x)=>{const d=el('div');d.append(el('h4',{textContent:t}),x);mo.append(d)};
  if(o.text)mo.append(el('p',{textContent:o.text}));
  if(o.cities?.length){const w=el('div',{className:'pl'});o.cities.slice(0,22).forEach(c=>{const p=PLACES.find(p=>p[5]===3&&norm(p[0])===norm(c)),b=el('button',{type:'button',textContent:c});b.onclick=()=>act(o,{n:p[0],c:p[1],t:'',x:p[3],y:p[4],z:3});w.append(b)});sec('看哪個縣市的畫面',w)}
  if(o.log?.length){const u=el('ol');o.log.forEach(g=>u.append(el('li',{textContent:TW(g.t).slice(11,16)+'　'+g.s})));sec('追查紀錄',u)}
  if(o.place||o.q){const w=el('div',{className:'soc'});w.append(...social(o.q||o.place.n+' '+o.title.replace(/：.*/,'')));sec('找網友貼文（待查證）',w)}
  const src=el('p',{textContent:'來源：'+o.src+'　'});src.append(el('a',{href:o.url,target:'_blank',rel:'noopener',textContent:'打開來源'}));mo.append(src);
  if(o.place){const b=el('button',{type:'button',className:'pri',textContent:'看附近畫面'});b.onclick=()=>act(o,o.place);bar.append(b)}
  else if(o.kind==='p')bar.append(el('a',{className:'pri btn',href:o.url,target:'_blank',rel:'noopener',textContent:'打開貼文'}));
  const t=el('button',{type:'button',className:o.place?'':'only'}),set=()=>{const v=nOpen.has(o.id);mo.hidden=!v;t.textContent=v?'收起':o.cities?.length&&!o.place?'選縣市看畫面':o.kind==='h'&&!o.place?'看大家在說什麼':'更多';t.setAttribute('aria-expanded',v)};
  t.onclick=()=>{nOpen.has(o.id)?nOpen.delete(o.id):nOpen.add(o.id);set()};set();bar.append(t);li.append(bar,mo);return li}
function paint(){
  const l=[...NEWS.values()].filter(worth).map(o=>({...o,s:o.score-Math.min(30,Math.max(0,Date.now()-o.at)/36e5*(/^W/.test(o.id)?.3:4)),cat:catOf(o)})).sort((a,b)=>(b.s>=80)-(a.s>=80)||b.at-a.at),inn=(o,v)=>v?o.cat===v:!o.quiet,show_=l.filter(o=>inn(o,nCat)).slice(0,40),top0=$('#news').scrollTop;
  $('#newsN').textContent=l.filter(o=>!o.quiet).length||'';clueMap(l.filter(o=>!o.quiet));
  $('#nPick').replaceChildren(...CATS.filter(([v])=>!v||v===nCat||l.some(o=>inn(o,v))).map(([v,t])=>{const k=l.filter(o=>inn(o,v)).length,b=el('button',{type:'button',textContent:t,disabled:!k&&nCat!==v});b.append(el('small',{textContent:k}));b.setAttribute('aria-pressed',nCat===v);b.onclick=()=>{nCat=v;paint();$('#news').scrollTop=0};return b}));
  rotSet(show_);const U=$('#newsL'),pics=show_.filter(o=>o.place).slice(0,5);for(const c of[...U.children])if(c!==leadLi)c.remove(); // 正在播的那格不動，其他重排
  U.append(...(show_.length?show_.map(o=>card(o,false,pics.includes(o))):nLast?[el('li',{className:'none',textContent:'目前沒有重大突發。上面輪流播各地現場，有事會馬上跳出來'})]:[1,2,3].map(()=>el('li',{className:'sk'}))));
  $('#news').scrollTop=top0;tick()}
/* 一直看得到它在跑：更新中有流動光條，平常倒數到下一次 */
let nNext=0;const EVERY=6e4;
function tick(){const T=TW(Date.now());$('#ckT').textContent=T.slice(11,19);$('#ckD').textContent=`${+T.slice(5,7)} 月 ${+T.slice(8,10)} 日 星期${'日一二三四五六'[new Date(Date.now()+288e5).getUTCDay()]}`;const s=Math.max(0,Math.ceil((nNext-Date.now())/1000)),b=$('#news');b.classList.toggle('busy',nBusy);document.body.classList.toggle('sync',nBusy);
  $('#nLive').textContent=nBusy?'正在更新…':`${s} 秒後再更新`;$('#nBar').style.transform=`scaleX(${nBusy?1:1-s*1000/EVERY})`;
  $('#newsT').textContent=(nLast?`上次更新 ${TW(nLast).slice(11,19)}`:'第一次查詢中')+(LOCAL?'':!nLast?'':!cloudAt?'，消防和防災通報暫時讀不到':Date.now()-cloudAt>54e5?`，雲端從 ${TW(cloudAt).slice(5,16).replace('T',' ')} 起沒有更新，消防案件可能不是最新`:`，消防和防災通報是雲端 ${TW(cloudAt).slice(11,16)} 查的`)}
setInterval(tick,1000);
let flT=0;
/* 斷行只斷在地名後面，不把「永康區」切開 */
const seg=t=>t.replace(/([縣市區鄉鎮路街段]|近海|附近|大學|】)(?=.)/g,'$1\u200b');
function alertNew(){
  const now=[...NEWS.values()].filter(o=>worth(o)&&!o.quiet);if(!nSeen){nSeen=new Set(now.map(o=>o.id));return}
  const add=now.filter(o=>!nSeen.has(o.id)).sort((a,b)=>b.score-a.score);add.forEach(o=>nSeen.add(o.id));
  const more=now.filter(o=>o.big&&!add.includes(o)&&o.score>=60).sort((a,b)=>b.score-a.score);more.forEach(o=>delete NEWS.get(o.id).big);
  const o=add.find(o=>o.score>=60&&Date.now()-o.at<3*36e5)||more[0];if(!o)return;const upd=more.includes(o);
  const b=$('#flash');b.replaceChildren(el('em',{textContent:(upd?'有新進展，':'')+TAG[o.kind]}),el('b',{textContent:o.title+(upd?'：'+o.log.at(-1).s:'')}));
  const g=el('button',{type:'button',textContent:o.place?'看附近畫面':'打開線索'}),x=el('button',{type:'button',textContent:'知道了'});g.onclick=()=>{b.hidden=true;o.place?act(o,o.place):newsPane(true)};x.onclick=()=>b.hidden=true;b.append(g,x);b.hidden=false;clearTimeout(flT);flT=setTimeout(()=>b.hidden=true,15e3);
  if('Notification'in window&&Notification.permission==='granted'&&document.hidden)try{const n=new Notification(o.title,{body:o.why+'（'+TAG[o.kind]+'）',tag:o.id});n.onclick=()=>{focus();o.place?act(o,o.place):newsPane(true)}}catch{}
  if(o.sudden&&o.place&&!upd){if(LOCAL&&$('#autoRec').checked)recNear(o.place,o.title,true);
    if(innerWidth<1200&&!cur&&!rec&&(!wallAt||wallAt.auto)&&document.activeElement!==$('#q')){b.hidden=true;wallOpen({x:o.place.x,y:o.place.y,label:o.place.n,q:o.q||o.place.n,auto:1,until:Date.now()+6e4});toast(o.title)}}} // 突發又沒在看別的：直接打開附近畫面，一分鐘後回到戰情室；寬螢幕由輪播直接切過去
/* 有新版就自己換：沒在看畫面、沒在錄影、沒在打字才換 */
const MINE=document.querySelector('script[src*="news.js?v="]')?.src.split('v=')[1];
async function fresh(){if(FILE||!MINE)return;try{const t=await(await fetch('./',{cache:'no-cache'})).text(),v=t.match(/news\.js\?v=(\w+)/)?.[1],w=t.match(/app\.css\?v=(\w+)/)?.[1],css=document.querySelector('link[href*="app.css?v="]')?.href.split('v=')[1];
  if(v&&(v!==MINE||w!==css)&&!cur&&!rec&&(!wallAt||wallAt.auto)&&!$('#q').value&&!document.querySelector('dialog[open]')&&sessionStorage.up!==v+w){sessionStorage.up=v+w;location.reload()}}catch{}}
document.addEventListener('visibilitychange',()=>document.hidden||fresh());
let nTurn=0;
/* 消息來源清單：每個來源怎麼查、上次什麼時候查到，不能用的寫原因 */
const SRCT={};
const NOFD={臺南市:['https://119dts.tncfd.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看'],新北市:['https://e.ntpc.gov.tw/v3/api/map/dynamic/layer/disaster','要真人驗證，自己打開看'],新竹市:['https://119.hcfd.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看'],雲林縣:['https://119.ylfire.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看'],宜蘭縣:['https://nfa119.e-land.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看'],屏東縣:['https://ptloc119.ptfire.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看'],澎湖縣:['https://119dts.phfd.gov.tw/DTS/caselist/html','網站規定不准程式讀，自己打開看']};
function srcList(){const o=$('#srcL');if(!$('#srcBox').open)return;const now=Date.now(),R=[];
  const row=(n,s,cls,u)=>{const li=el('li',{className:cls||''});li.append(u?el('a',{href:u,target:'_blank',rel:'noopener',textContent:n}):el('b',{textContent:n}),el('span',{textContent:s}));R.push(li)},head=t=>R.push(el('li',{className:'hd',textContent:t}));
  const seen=(k,only)=>{const t=SRCT[k];if(t&&now-t<54e5)return[ago(t)+'查到','on'];return[t?'上次查到是 '+TW(t).slice(5,16).replace('T',' '):!LOCAL&&only?'只有電腦版查得到':'目前讀不到，會一直重試','off']};
  head('自動查');
  for(const k of['臺北市消防局','臺中市消防局','桃園市消防局','高雄市消防局','彰化縣消防局','苗栗縣消防局','南投縣消防局','嘉義市消防局','嘉義縣消防局','國道即時事件','警廣路況','臺鐵行車狀況','NCDR 防災通報'])row(k.replace('消防局','消防局 119').replace('NCDR ','各機關'),...seen(k,1));
  row('氣象署警特報','每 3 分鐘查','on');row('氣象署地震報告',...seen('氣象署地震報告'));row('歐洲地震中心即時推送',eqOn?'連線中，一有就推過來':'重新連線中',eqOn?'on':'off');row('Google 搜尋趨勢',...seen('Google 搜尋趨勢'));row('PTT 突發貼文標題',...seen('PTT',1));row('中央社、自由時報標題',...seen('自由時報',1));
  head('按一下就搜（平台不准程式自動抓，或要付費）');
  for(const[n,s]of[['臉書、脆、IG','規定不准自動抓'],['TikTok','規定不准自動抓'],['X','要開帳號付費'],['YouTube','要申請金鑰'],['Dcard','沒有開放自動讀取']])row(n,s+'，每條線索裡有按鈕');
  head('要自己打開看');
  for(const[c,[u,s]]of Object.entries(NOFD))row(c+'消防局 119',s,'',u);
  for(const k of['基隆市消防局','臺東縣消防局'])SRCT[k]&&now-SRCT[k]<54e5?row(k+' 119',...seen(k)):row(k+' 119','網站憑證過期，修好會自動加入');
  row('台電停電查詢','要輸入地址和驗證碼，自己打開看','','https://service.taipower.com.tw/nds/ndsWeb/ndft101.aspx');
  head('還沒找到能用的即時來源');
  for(const k of['新竹縣消防局 119','金門縣消防局 119'])row(k,'網站連不上');for(const k of['花蓮縣消防局 119','連江縣消防局 119'])row(k,'沒找到公開的即時案件頁');row('高鐵、捷運異常','沒找到免申請的即時來源');
  o.replaceChildren(...R)}
$('#srcBox').ontoggle=srcList;
async function news(){if(nBusy)return;nBusy=true;nNext=Date.now()+EVERY;tick();const jobs=[relay()];if(nTurn%3===0)jobs.push(warn());nTurn++;
  await Promise.allSettled(jobs);nLast=Date.now();nBusy=false;alertNew();paint();srcList();if(nTurn%2===0)fresh()}
$('#bell').onclick=async()=>{if(!('Notification'in window))return toast('這個瀏覽器不能跳通知，網頁開著時會在上方提醒');const r=await Notification.requestPermission();toast(r==='granted'?'開好了，網頁開著時有新線索會通知你':'沒有開啟通知，網頁開著時會在上方提醒');if(r==='granted')$('#bell').hidden=true};
if('Notification'in window&&Notification.permission==='granted')$('#bell').hidden=true;

/* 電腦版直接錄影：不用按允許，存進「錄影」資料夾 */
const canRec=c=>['img','snap','air'].includes(c.mode)||(c.mode==='frame'&&/^https:\/\/(motoretag\.taichung|cctv5\.itc\.tbkc|trafficcctv\.nantou|dfm\.ardswc)\./.test(c.url));
async function recNear(p,label,auto){
  const keys=nearCams(p).filter(([,c])=>canRec(c)).slice(0,10).map(([,c])=>c.key);if(!keys.length)return toast('附近沒有能直接錄的鏡頭');
  try{const r=await(await fetch('/api/rec',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({keys,label,want:6,sec:120})})).json();toast(r.ok?`${auto?'自動':''}開始錄附近畫面，2 分鐘後存好`:r.msg);recState()}catch{toast('錄影程式沒有回應，請重新打開監視台')}}
let rsT=0,recRun=0;async function recState(){clearTimeout(rsT);if(!LOCAL)return;try{const d=await(await fetch('/api/state')).json(),b=$('#recS');recRun=d.run;b.hidden=!d.run&&!d.last;b.textContent=d.run?d.left?`正在錄 ${d.run} 支，剩 ${d.left} 秒`:'正在存檔…':`已存好 ${d.last} ${d.what||'支影片'}，打開資料夾`;b.classList.toggle('on',!!d.run);if(d.run)rsT=setTimeout(recState,2000)}catch{}}
// 電腦版一律由監視台直接錄，不跳出允許；附近全是不能直接錄的（臺北市），才用擷取分頁
$('#wallRec').onclick=()=>{if(!wallAt)return;if(!LOCAL||(canTab&&!nearCams(wallAt).some(([,c])=>canRec(c))))return wallSave();recNear(wallAt,wallAt.label)};$('#recS').onclick=()=>fetch('/api/open',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
$('#autoBox').hidden=!LOCAL;
