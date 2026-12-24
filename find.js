'use strict';
/* 事件或地名 → 最近的鏡頭 */
let pick=null,opts=[];
const TAIL=/(國家公園|國家風景區|風景特定區|風景區|國家森林遊樂區|森林遊樂區|遊憩區|遊客中心|觀光漁港|生態保護區|夜景)$/;
const BIGC=['臺北市','新北市','桃園市','臺中市','臺南市','高雄市']; // 同名地點先猜人多的縣市
let SPOT=null;
function spots(){ // 名稱,縣市,鄉鎮,經度,緯度,種類(0景點 1鄉鎮 2村里 3縣市 4道路)
  if(SPOT)return SPOT;SPOT=[];
  const put=(n,p,alias)=>SPOT.push({k:norm(n),n:p[0],c:p[1],t:p[2],x:p[3],y:p[4],z:p[5],a:alias?1:0}),road={};
  for(const p of PLACES){
    put(p[0],p);
    if(p[5]===0){const s=p[0].replace(TAIL,'');if(s!==p[0]&&s.length>1)put(s,p,1)}
    if(p[5]===1){if(p[0].length>2)put(p[0].slice(0,-1),p,1)}
    if(p[5]===3)put(p[0].slice(0,2),p,1);
  }
  for(const c of C)if(c.k===2&&c.x&&/[路街道橋]$/.test(c.road)&&c.road.length>2){const r=road[c.county+c.town+c.road]??=[c.road,c.county,c.town,0,0,4,0];r[3]+=c.x;r[4]+=c.y;r[6]++}
  for(const r of Object.values(road)){r[3]/=r[6];r[4]/=r[6];put(r[0],r)}
  return SPOT}
function places(q){
  const n=norm(q);if(n.length<2)return[];const out=[];
  for(const s of spots()){
    if(s.k.length<2||!n.includes(s.k))continue;
    let v=s.k.length*10-s.a+[3,4,0,2,1][s.z]+Math.max(0,6-BIGC.indexOf(s.c))*.1*(BIGC.includes(s.c)?1:0);
    if(s.z!==3&&n.includes(s.c.slice(0,2))&&!s.k.includes(s.c.slice(0,2)))v+=15;
    if(s.t&&s.z!==1&&n.includes(norm(s.t).slice(0,-1))&&!s.k.includes(norm(s.t).slice(0,-1)))v+=15;
    if(s.a&&/國家公園$/.test(s.n))v+=2;
    if(s.z===0&&/山$/.test(s.k)&&s.a)v+=3;
    out.push({...s,v});
  }
  out.sort((a,b)=>b.v-a.v);const seen=new Set(),r=[];
  for(const o of out){const k=o.n+o.c+o.t;if(!seen.has(k)){seen.add(k);r.push(o)}if(r.length>7)break}
  return r}
const where_=p=>p.n+(p.z===3||p.label?'':`（${p.n===p.t||!p.t?p.c:p.c+p.t}）`);
function hint(){
  const h=$('#hint');h.replaceChildren();const s=me&&me.label;h.hidden=!s&&!opts.length;if(h.hidden)return;
  if(s){const d=hits[0]&&hits[0].d;h.append(el('p',{textContent:d>10?`「${me.label}」附近沒有公開鏡頭，最近的在 ${dist(d)} 外`:`離「${me.label}」最近的鏡頭`}))}
  else{const b=el('button',{type:'button',className:'go',textContent:`找離「${opts[0].n}」最近的鏡頭`});b.onclick=()=>spot(opts[0]);h.append(b)}
  const d=el('div');opts.filter(o=>!s||where_(o)!==me.full).slice(s?0:1).forEach(o=>{const b=el('button',{type:'button',textContent:where_(o)});b.onclick=()=>spot(o);d.append(b)});
  if(s){const x=el('button',{type:'button',textContent:'清除搜尋'});x.onclick=()=>{$('#q').value='';opts=[];wallClose();clearSpot();run();home()};d.prepend(x)}
  if(d.children.length)h.append(d)}
function clearSpot(){if(me&&me.label){me=null;meM?.remove()}hint()}
function spot(p,open=true,to='list'){
  $('#near').setAttribute('aria-pressed','false');$('#county').value='';pick=null;meM?.remove();
  me={x:p.x,y:p.y,label:p.n,full:where_(p)};
  meM=L.circleMarker([p.y,p.x],{radius:11,color:'#c22a20',weight:4,fillColor:'#ffd166',fillOpacity:1}).bindTooltip(p.n,{permanent:true,direction:'top',offset:[0,-10]}).addTo(map);
  run(true);hint();tab(to);if(open)wallOpen({...me,q:$('#q').value.trim()||p.n});else wallClose()}
function typed(enter){
  const q=$('#q').value.trim();if(me&&me.label){me=null;meM?.remove()}
  opts=places(q);const top=opts[0];
  const direct=C.some(c=>q.split(/\s+/).map(norm).every(w=>c.s.includes(w)));
  if(q&&top&&(enter&&!(/\d/.test(q)&&direct)||!direct))return spot(top,!!enter); // 一句話或按搜尋：直接找最近
  if(q&&document.body.classList.contains('vnews'))tab('list');
  hint();run(!!q);if(!enter||!q)return;
  const h=hits.find(c=>c.x);if(h)return wallOpen({x:h.x,y:h.y,label:q,q});
  toast(SKY.test(q)?'幫你打開衛星雲圖':'認不出地點，換成鄉鎮、路名或景點再試一次');if(SKY.test(q))show(SAT)}
const SKY=/衛星|雲圖|颱風|鋒面|寒流|豪雨|雷雨/;
$('#go').onsubmit=e=>{e.preventDefault();clearTimeout(tq);typed(true);$('#q').blur()};
['陽明山','臺北車站','高雄市','合歡山','颱風雲圖'].forEach(t=>{const b=el('button',{type:'button',textContent:t});b.onclick=()=>{$('#q').value=t;typed(true)};$('#tips').append(b)});
map.on('contextmenu',e=>{opts=[];spot({n:'地圖上選的點',label:1,x:e.latlng.lng,y:e.latlng.lat,z:3,c:'',t:''})});

/* 右邊：依單位、依地區 */
let tree='by';
function choose(p){pick=p;if(p&&me&&me.label)clearSpot();run(!!p);if(p&&innerWidth<=820)unit(false)}
function unit(open){$('#unit').hidden=!open;$('#unitBtn').setAttribute('aria-expanded',open);if(open)grow()}
const tally=(l,f)=>{const m=new Map();for(const c of l){const k=f(c);if(k)m.set(k,(m.get(k)||0)+1)}return m};
const row=(t,n,f)=>{const b=el('button',{type:'button',textContent:t});b.append(el('small',{textContent:n.toLocaleString()+' 支'}));b.onclick=f;return b};
const fold=(t,n,fill)=>{const d=el('details'),s=el('summary',{textContent:t});s.append(el('small',{textContent:n.toLocaleString()+' 支'}));d.append(s);d.ontoggle=()=>{if(d.open&&d.children.length===1)d.append(...fill())};return d};
const big=m=>[...m].sort((a,b)=>b[1]-a[1]);
function grow(){
  const T=$('#tree');T.replaceChildren();T.scrollTop=0;$('#uBy').setAttribute('aria-pressed',tree==='by');$('#uAt').setAttribute('aria-pressed',tree==='at');
  if(tree==='by')big(tally(C,c=>GROUP[c.by])).sort((a,b)=>a[0].startsWith('民間')-b[0].startsWith('民間')).forEach(([g,n])=>T.append(fold(g,n,()=>{
    const f=c=>GROUP[c.by]===g;return[row(g+' 全部',n,()=>choose({t:g,f})),...big(tally(C.filter(f),c=>c.by)).map(([b,m])=>row(b.replace('YouTube 頻道：',''),m,()=>choose({t:b.replace('YouTube 頻道：',''),f:c=>c.by===b})))]})));
  else[...$('#county').options].slice(1).forEach(({value:a})=>{const l=C.filter(c=>c.county===a);T.append(fold(a,l.length,()=>[row(a+' 全部',l.length,()=>choose({t:a,f:c=>c.county===a})),
    ...big(tally(l,c=>c.town)).map(([t,n])=>{const tl=l.filter(c=>c.town===t);return fold(t,n,()=>[row(t+' 全部',n,()=>choose({t:a+t,f:c=>c.county===a&&c.town===t})),...big(tally(tl,c=>c.vill)).map(([v,m])=>row(v,m,()=>choose({t:a+t+v,f:c=>c.county===a&&c.town===t&&c.vill===v})))])})]))});
}
$('#unitBtn').onclick=()=>unit($('#unit').hidden);$('#uClose').onclick=()=>unit(false);
$('#uBy').onclick=()=>{tree='by';grow()};$('#uAt').onclick=()=>{tree='at';grow()};

/* 環境部空品測站：每 10 分鐘一張，可以往回看 */
const TW=t=>new Date(t+288e5).toISOString(),flat=()=>Math.floor(Date.now()/6e5)*6e5;
const airUrl=(c,t)=>{const s=TW(t).replace(/\D/g,'');return`https://airtw.moenv.gov.tw/AirSitePic/${s.slice(0,8)}/${c.url}-${s.slice(0,12)}.jpg`};
function air(c){
  const past=c.at!=null,first=past?c.at:flat()-6e5,i=el('img',{alt:c.name+' 照片'});$('#screen').prepend(i);let k=0;
  const go=()=>{const t=first-k*6e5,n=new Image();n.onload=()=>{if(cur!==c||!i.isConnected)return;i.src=n.src;c.pic=n.src;c.t=t;$('#bt').value=TW(t).slice(0,16);live((past&&innerWidth>820?'過去 ':'')+TW(t).slice(5,16).replace('T',' ').replace('-','/'));saveBar(c)};
    n.onerror=()=>{if(cur!==c||!i.isConnected)return;if(++k<(past?3:12))go();else msg(past?'這個時間沒有照片，換一個時間試試':'這個測站現在沒有新照片，可以選較早的時間看')};n.src=airUrl(c,t)};
  $('#bt').min=TW(Date.now()-364*864e5).slice(0,16);$('#bt').max=TW(Date.now()).slice(0,16);go()}
$('#back').onclick=e=>{const m=e.target.dataset.m;if(!m||!cur)return;cur.at=m==='now'?null:Math.min((cur.t||flat())+m*6e4,flat());play(cur)};
$('#bt').onchange=e=>{if(!e.target.value||!cur)return;cur.at=Math.floor(Date.parse(e.target.value+':00+08:00')/6e5)*6e5;play(cur)};
let LOCAL=false; // 電腦版監視台才有代抓新聞和直接錄影
const begin=async()=>{if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname))try{const r=await fetch('/api/hi');LOCAL=r.ok&&(await r.json()).app==='cctv'}catch{}
  $('#autoBox').hidden=!LOCAL;paint();news();setInterval(news,EVERY);eqLive();if(LOCAL)setInterval(async()=>{if(nBusy)return;const l=await grabJ('/api/eq');if(l?.some(a=>!NEWS.has('Q'+a.id))){l.forEach(eqPut);alertNew();paint()}},2e4);recState()};
