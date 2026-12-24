'use strict';
// 欄位順序同 build.py：編號,類別,名稱,縣市,鄉鎮,經度,緯度,播法,網址,單位,路名,里程,方向,官方頁
const KIND=['國道','省道','市區路口','觀光景點','防災環境','民間直播'], COLOR=[0,1,2,3,4,5].map(k=>`var(--k${k})`), ALL=()=>new Set(KIND.keys());
const C=CAMS.map((a,i)=>({i,id:a[0],k:a[1],name:a[2],county:a[3],town:a[4],x:a[5],y:a[6],mode:a[7],url:a[8],by:a[9],road:a[10],mile:a[11],dir:a[12],off:a[13],vill:a[14]||'',ap:a[15]||0}));
const norm=s=>s.toLowerCase().replace(/台/g,'臺').replace(/\s+/g,'');
C.forEach(c=>{c.s=norm([c.name,c.county,c.town,c.vill,c.road,c.mile,c.by,c.id].join('|'));c.key=c.k+'~'+c.id});
// 不同縣市會用同一個編號，重複的加上縣市（還重複再加序號），才不會認錯支；monitor.py 用同一套規則
{const n={},u={};C.forEach(c=>n[c.key]=(n[c.key]||0)+1);C.forEach(c=>{if(n[c.key]>1){let k=c.key+'~'+c.county;u[k]=(u[k]||0)+1;c.key=u[k]>1?k+'~'+u[k]:k}})}
const $=s=>document.querySelector(s), el=(t,p={})=>Object.assign(document.createElement(t),p);
const store={get(){try{return new Set(JSON.parse(localStorage.getItem('fav')||'[]'))}catch{return new Set()}},set(v){try{localStorage.setItem('fav',JSON.stringify([...v]))}catch{}}};
let favs=store.get(), on=ALL(), onlyFav=false, me=null, hits=[], shown=0, cur=null, timers=[];
const toast=t=>{const e=$('#toast');e.textContent=t;e.classList.add('on');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('on'),2600)};
const km=(a,b)=>{const r=Math.PI/180,m=Math.sin((b.y-a.y)*r/2)**2+Math.cos(a.y*r)*Math.cos(b.y*r)*Math.sin((b.x-a.x)*r/2)**2;return 12742*Math.asin(Math.sqrt(m))};
const dist=d=>d<1?Math.round(d*1000)+' 公尺':d.toFixed(1)+' 公里';

/* 地圖 */
const HOME=[[23.75,120.95],innerWidth<=820?7:8];
const map=L.map('map',{zoomControl:false,minZoom:6,maxZoom:18}).setView(...HOME);
L.control.zoom({position:'bottomright',zoomInTitle:'放大',zoomOutTitle:'縮小'}).addTo(map);
L.tileLayer('https://wmts.nlsc.gov.tw/wmts/EMAP/default/GoogleMapsCompatible/{z}/{y}/{x}',{className:'base',maxZoom:18,attribution:'地圖：內政部國土測繪中心'}).addTo(map);
map.attributionControl.setPrefix('');
const pin=(c,sel)=>{const s=sel?24:18;return L.divIcon({className:'',html:`<div class="pin${sel?' on':''}" style="--c:${COLOR[c.k]};width:${s}px;height:${s}px"></div>`,iconSize:[s,s]})};
const group=L.markerClusterGroup({chunkedLoading:true,maxClusterRadius:56,disableClusteringAtZoom:16,showCoverageOnHover:false,
  iconCreateFunction:g=>{const n=g.getChildCount(),s=n<10?30:n<100?36:n<1000?44:54;return L.divIcon({className:'',html:`<div class="clu" style="width:${s}px;height:${s}px">${n}</div>`,iconSize:[s,s]})}}).addTo(map);
C.forEach(c=>{if(c.x)c.m=L.marker([c.y,c.x],{icon:pin(c),title:c.name,keyboard:false}).on('click',()=>show(c))});
let selM=null,meM=null;

/* 篩選 */
const RANK=[3,4,2,0,1,5]; // 清單先後：景點、河川、路口、國道、省道、民間
if(innerWidth<520)$('#q').placeholder='哪裡出事了？';
$('#sum').textContent=`${C.length.toLocaleString()} 支公開鏡頭`;
'基隆市 臺北市 新北市 桃園市 新竹市 新竹縣 苗栗縣 臺中市 彰化縣 南投縣 雲林縣 嘉義市 嘉義縣 臺南市 高雄市 屏東縣 宜蘭縣 花蓮縣 臺東縣 澎湖縣 金門縣 連江縣'.split(' ').forEach(n=>$('#county').append(el('option',{value:n,textContent:n})));
KIND.forEach((n,k)=>{
  const b=el('button',{type:'button'});b.style.setProperty('--c',COLOR[k]);b.append(n,el('small'));
  // 全開時點一個＝只看這類；只剩這類時再點＝全開
  b.onclick=()=>{if(on.size===KIND.length)on=new Set([k]);else if(on.has(k)&&on.size===1)on=ALL();else if(on.has(k))on.delete(k);else on.add(k);run()};
  $('#kinds').append(b)});
function run(fit=false){
  const spot=me&&me.label, words=spot?[]:$('#q').value.trim().split(/\s+/).map(norm).filter(Boolean), cty=spot?'':$('#county').value;
  const base=C.filter(c=>(!cty||c.county===cty)&&(!onlyFav||favs.has(c.key))&&words.every(w=>c.s.includes(w))&&(!pick||pick.f(c))&&(!spot||c.x));
  [...$('#kinds').children].forEach((b,k)=>{b.setAttribute('aria-pressed',on.has(k));b.lastChild.textContent=base.filter(c=>c.k===k).length.toLocaleString()});
  hits=base.filter(c=>on.has(c.k));
  if(me){hits.forEach(c=>c.d=c.x?km(me,c):1e9);hits.sort((a,b)=>a.d-b.d);if(spot)hits=hits.filter((c,i)=>i<30||c.d<=20).slice(0,300)}
  else hits.sort((a,b)=>RANK[a.k]-RANK[b.k]||a.i-b.i);
  $('#count').textContent=hits.length?`找到 ${hits.length.toLocaleString()} 支${me?'，由近到遠':''}${pick?'｜只看：'+pick.t:''}`:'';
  if(pick){const x=el('button',{type:'button',textContent:'取消只看'});x.onclick=()=>choose(null);$('#count').append(x)}
  $('#list').replaceChildren();$('#list').scrollTop=0;shown=0;more();
  if(!hits.length)$('#list').append(el('li',{className:'none',textContent:onlyFav?'還沒有收藏。打開一支鏡頭，按「收藏」就會放在這裡。':'找不到符合的鏡頭。換短一點的字，或把縣市改回「全部縣市」。'}));
  if(!hits.length)$('#count').textContent='找到 0 支';
  group.clearLayers();const ms=hits.filter(c=>c.m).map(c=>c.m);group.addLayers(ms);
  layout();
  if(spot&&fit){const n=hits.slice(0,12).map(c=>[c.y,c.x]);map.fitBounds(L.latLngBounds([[me.y,me.x],...n]),{paddingTopLeft:[50,60],paddingBottomRight:[$('#unit').hidden||innerWidth<=820?50:380,50],maxZoom:15})}
  else if(fit&&ms.length)map.fitBounds(L.latLngBounds(ms.map(m=>m.getLatLng())),{padding:[40,40],maxZoom:15});
}
function item(c,d){
  const li=el('li'),b=el('button',{type:'button'});b.style.setProperty('--c',COLOR[c.k]);
  b.append(el('b',{textContent:c.name}),el('span',{textContent:[d!=null&&d<1e8?(c.ap&&d<1?'就在這一帶':(c.ap?'約 ':'')+dist(d)):'',KIND[c.k],c.county+c.town+c.vill,c.mile,c.dir,c.mode==='link'||c.mode==='cert'?'要到官方網站看':''].filter(Boolean).join('　')}));
  b.onclick=()=>show(c,true);li.append(b);return li}
function more(){const f=document.createDocumentFragment();hits.slice(shown,shown+60).forEach(c=>f.append(item(c,me?c.d:null)));shown+=60;$('#list').append(f)}
$('#list').onscroll=e=>{const t=e.target;if(shown<hits.length&&t.scrollTop+t.clientHeight>t.scrollHeight-500)more()};
let tq;$('#q').oninput=()=>{clearTimeout(tq);tq=setTimeout(()=>typed(false),250)};
$('#county').onchange=()=>{run(!!$('#county').value);if(!$('#county').value)map.setView(...HOME)};
$('#fav').onclick=()=>{onlyFav=!onlyFav;$('#fav').setAttribute('aria-pressed',onlyFav);run(onlyFav)};
$('#near').onclick=()=>{
  const b=$('#near'),done=()=>{b.classList.remove('busy');b.textContent='我附近'};
  if(me&&me.label)clearSpot();
  if(me){me=null;b.setAttribute('aria-pressed','false');meM?.remove();run();return}
  if(!navigator.geolocation)return toast('這個瀏覽器沒有定位功能');
  b.classList.add('busy');b.textContent='定位中';
  navigator.geolocation.getCurrentPosition(p=>{
    done();me={x:p.coords.longitude,y:p.coords.latitude};b.setAttribute('aria-pressed','true');
    meM=L.circleMarker([me.y,me.x],{radius:9,color:'#10231f',weight:3,fillColor:'#ffd166',fillOpacity:1}).addTo(map);run();map.setView([me.y,me.x],14);wallOpen({...me,label:'你',q:'監視器'})},
   ()=>{done();toast('沒有取得位置，請允許瀏覽器使用定位')},{timeout:12000,maximumAge:60000})};

/* 影像 */
// 臺中官方頁把寬螢幕畫面壓成 352×240、放在路名下面（2026-12-24 實測在 11,37）：對準畫面放大，還原比例
function fitTc(box,f){if(!/^https:\/\/motoretag\.taichung\./.test(f.src))return;
  const set=()=>{const w=box.clientWidth,h=box.clientHeight;if(!w||!f.isConnected)return f.isConnected||ro.disconnect();const a=w/352,b=h/240;f.style.cssText=`width:1800px;height:300px;right:auto;bottom:auto;background:#0b1412;transform-origin:0 0;transform:translate(${-11*a}px,${-37*b}px) scale(${a},${b})`},ro=new ResizeObserver(set);ro.observe(box);set()}
function stop(){$('#vlive').hidden=true;timers.forEach(clearTimeout);timers=[];const s=$('#screen');s.querySelectorAll('img').forEach(i=>{i.onload=i.onerror=null;i.src='data:,'});s.replaceChildren()}
function msg(t,load){let m=$('#screen .msg');if(!m){m=el('div');$('#screen').append(m)}m.className='msg'+(load?' load':'');m.replaceChildren(el('div',{textContent:t}));return m}
const live=t=>{$('#screen .msg')?.remove();$('#vlive').textContent=t;$('#vlive').hidden=false};
function fail(c){stop();const m=msg('這支鏡頭現在沒有畫面，可能是機關在維修或連線中斷'),b=el('button',{type:'button',textContent:'再試一次'});b.onclick=()=>play(c);m.append(b)}
function play(c){
  stop();const s=$('#screen'),later=(f,t)=>{const id=setTimeout(f,t);timers.push(id);return id};
  if(c.mode==='cert'){msg('縣府這台影像主機的安全憑證過期，瀏覽器會擋下畫面，要等對方更新');return}
  if(c.mode==='ytlink'||(c.mode==='yt'&&FILE)||noFile(c)){const m=msg(noFile(c)?'這個機關不給下載版播放，請用網頁版看':c.mode==='yt'?'下載版不能直接播 YouTube，請到 YouTube 看':'這個頻道只開放在 YouTube 上看');m.append(el('a',{href:noFile(c)?c.url:'https://www.youtube.com/watch?v='+c.url,target:'_blank',rel:'noopener',textContent:noFile(c)?'打開官方畫面':'到 YouTube 看'}));return}
  if(c.mode==='link'){const m=msg('這個機關只開放在自己的網站上看');m.append(el('a',{href:c.off||c.url,target:'_blank',rel:'noopener',textContent:c.off?'到官方網站找這支':'開啟官方即時影像'}));return}
  msg('正在連線…',true);
  if(c.mode==='air')return air(c);
  if(c.mode==='sat')return sat();
  if(c.mode==='img'){
    // 有些主機（國道）約 5 秒就主動斷線，瀏覽器會把圖清成黑的：
    // 每 0.4 秒把畫面留一份在底下，斷了就接回去，連續接不上才說沒畫面
    const keep=el('canvas'),g=keep.getContext('2d');s.prepend(keep);
    let i,tries=0,seen=false,wait=0;
    const link=()=>{
      i?.remove();i=el('img',{alt:c.name+' 即時影像'});if(c.open)i.crossOrigin='anonymous';i.style.opacity=0;wait=0;
      i.onerror=()=>{if(c.open&&!seen){c.open=false;saveBar(c)}wait=1e9};i.src=c.url+(tries?(c.url.includes('?')?'&':'?')+'_r='+Date.now():'');keep.after(i)};
    const tick=()=>{
      if(i.naturalWidth>1){
        if(i.style.opacity!=='1'){i.style.opacity=1;live('即時')}
        seen=true;tries=0;wait=0;
        if(keep.width!==i.naturalWidth||keep.height!==i.naturalHeight){keep.width=i.naturalWidth;keep.height=i.naturalHeight}
        try{g.drawImage(i,0,0)}catch{}
      }else{
        wait+=400;const shown_=i.style.opacity==='1';
        if(shown_||wait>(seen?8000:25000)){ // 剛斷線，或等太久
          if(shown_)tries=1;else if(++tries>(seen?3:1))return fail(c);
          link();
        }else if(!seen&&wait===6000)msg('對方主機比較慢，還在等畫面…',true);
      }
      later(tick,400)};
    link();tick();
  }else if(c.mode==='snap'){
    const i=el('img',{alt:c.name+' 即時影像'});if(c.open)i.crossOrigin='anonymous';s.prepend(i);let miss=0;
    const next=()=>{
      const n=new Image();if(c.open)n.crossOrigin='anonymous';let over=false;
      const end=good=>{if(over)return;over=true;clearTimeout(t);if(!i.isConnected)return;
        if(good){miss=0;i.src=n.src;live(c.k===4?'定時照片':'每 3 秒');later(next,c.k===4?20000:3000)}else if(++miss>2)fail(c);else later(next,1500)};
      const t=later(()=>end(false),12000);
      n.onload=()=>end(true);n.onerror=()=>{if(c.open&&!i.src){c.open=false;saveBar(c)}end(false)};n.src=c.url+(c.url.includes('?')?'&':'?')+'t='+Date.now()};
    next();
  }else{
    const f=el('iframe',{title:c.name+' 即時影像',allow:'autoplay; fullscreen; picture-in-picture',allowFullscreen:true}),clr=()=>$('#screen .msg')?.remove();
    f.onload=clr;f.src=c.mode==='yt'?`https://www.youtube.com/embed/${c.url}?autoplay=1&mute=1&playsinline=1`:c.url;s.prepend(f);fitTc(s,f);later(clr,9000);
  }
}
// 2026-12-24 實測：這些主機允許網頁直接存檔
const OPEN=/^https:\/\/(nvr[123]\.hccg\.gov\.tw|cctv(-2)?\.klcg\.gov\.tw|ls\.ardswc\.gov\.tw|cctv4\.itc\.tbkc\.gov\.tw)[:/]/i;
function show(c,move){
  if(wallAt)wallStop();stopRec();c.at=null;const sky=c.mode==='sat';$('#back').hidden=c.mode!=='air'&&!sky;$('#satBar').hidden=!sky;$('#vfav').hidden=sky;$('#screen').classList.toggle('sq',sky);$('#backTip').textContent=sky?'可以往回看 48 小時，每 10 分鐘一張':'可以往回看，每 10 分鐘一張';c.open=OPEN.test(c.url);cur=c;saveBar(c);const v=$('#view');v.hidden=false;v.scrollTop=0;v.style.setProperty('--c',COLOR[c.k]);
  $('#vkind').textContent=sky?'衛星':KIND[c.k];$('#vname').textContent=c.name;favBtn();
  const no='未提供',rows=[['地區',c.county+c.town+c.vill||no],[c.k<3?'路名':'地點',c.k<3?c.road||no:c.name]];
  if(sky)rows.splice(0,2,['看得到','雲、颱風、鋒面的動向'],['看不到','街道、巷弄和事故現場，請改看路口鏡頭']);
  if(c.k<3)rows.push(['里程',c.mile||no],['方向',c.dir||no]);
  if(c.k===5)rows.push(['性質','民間頻道自行公開的直播，不是政府鏡頭']);
  if(sky)rows.push(['提供單位',c.by]);else rows.push(['座標',c.x?`${c.y}, ${c.x}${['','（依景點位置推估）','（推估，鄉鎮中心）','（官方只給概略位置）'][c.ap]}`:no],['提供單位',c.by],['鏡頭編號',c.id]);
  $('#info').replaceChildren(...rows.flatMap(([a,b])=>[el('dt',{textContent:a}),el('dd',{textContent:b})]));
  const o=$('#voff');o.href=c.off||(c.mode.startsWith('yt')?'https://www.youtube.com/watch?v='+c.url:c.url);
  o.hidden=c.mode.endsWith('link')||c.mode==='cert';o.textContent='畫面卡住？改到官方來源看';
  const nb=c.x?C.filter(n=>n!==c&&n.x&&Math.abs(n.x-c.x)<.3&&Math.abs(n.y-c.y)<.3).map(n=>[km(c,n),n]).sort((a,b)=>a[0]-b[0]).slice(0,6):[];
  $('#nh').hidden=!nb.length;$('#nearby').replaceChildren(...nb.map(([d,n])=>item(n,d)));
  selM?.remove();
  if(c.x){selM=L.marker([c.y,c.x],{icon:pin(c,true),zIndexOffset:9999,keyboard:false}).addTo(map);if(move)map.setView([c.y,c.x],Math.max(map.getZoom(),14))}
  history.replaceState(null,'','#'+encodeURIComponent(c.key));document.title=c.name+'｜全台監視器';play(c);
}
function hide(){stopRec();stop();cur=null;$('#view').hidden=true;selM?.remove();history.replaceState(null,'',location.pathname+location.search);document.title='全台監視器｜公開即時影像';if(wallAt&&!wallKeep)wallDraw()}
function favBtn(){$('#vfav').textContent=favs.has(cur.key)?'已收藏':'收藏'}
$('#vclose').onclick=hide;
addEventListener('keydown',e=>{if(e.key==='Escape'&&cur&&!$('#about').open)hide()});
$('#vfav').onclick=()=>{const h=favs.has(cur.key);h?favs.delete(cur.key):favs.add(cur.key);store.set(favs);favBtn();toast(h?'已取消收藏':'已收藏，在「找鏡頭」按「收藏」就找得到');if(onlyFav)run()};
$('#vshare').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('連結已複製，貼給同事就能看同一支')}catch{toast('這個瀏覽器不能自動複製，請複製網址列')}};
let away=0;
// 切到別的視窗 8 秒後就斷線，不佔機關頻寬；回來自動接上
document.addEventListener('visibilitychange',()=>{if(!cur||rec||!['img','snap'].includes(cur.mode))return;clearTimeout(away);if(document.hidden)away=setTimeout(()=>{stop();away=0},8000);else if(!away||!timers.length)play(cur)});
$('#aboutBtn').onclick=()=>$('#about').showModal();$('#aboutClose').onclick=()=>$('#about').close();
$('#date').textContent='鏡頭清單整理日期：2026 年 12 月 24 日';

/* 手機：地圖／清單切換 */
function layout(){document.documentElement.style.setProperty('--hd',$('header').offsetHeight+'px');document.documentElement.style.setProperty('--sw',$('#side').offsetWidth+'px');map.invalidateSize()}
const tab=v=>{document.body.classList.remove('vnews','vmap','vlist');document.body.classList.add('v'+v);[...$('#tabs').children].forEach(b=>b.classList.toggle('on',b.dataset.v===v));layout()};
$('#tabs').onclick=e=>{const b=e.target.closest('button');if(b)tab(b.dataset.v)};addEventListener('resize',layout);
/* 視窗大小一變，還沒動過地圖就拉回全台，動過的留在原地 */
let touched=false;for(const t of['pointerdown','wheel'])$('#map').addEventListener(t,()=>touched=true,{passive:true,capture:true});

