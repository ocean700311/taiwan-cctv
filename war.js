'use strict';
/* 新聞戰情室：官方縣市界線、每支鏡頭一個光點、出事地點發光擴散、最新消息一直上字 */
$('#map').append($('#satBtn'),$('#war'));L.DomEvent.disableClickPropagation($('#war')).disableScrollPropagation($('#war'));L.DomEvent.disableClickPropagation($('#satBtn'));
const calmly=matchMedia('(prefers-reduced-motion:reduce)').matches,FAR=9.6;

/* 台灣 */
for(const[n,z]of[['relief',245],['land',250],['coast',252],['dots',260],['names',270]]){map.createPane(n).style.zIndex=z;map.getPane(n).style.pointerEvents='none'}
L.imageOverlay(RELIEF,[[21.85,119.95],[25.35,122.05]],{pane:'relief',interactive:false}).addTo(map);
const landL={},line_=f=>{let x=0,y=0;const o=[];for(let i=0;i<f.length;i+=2){x+=f[i];y+=f[i+1];o.push([y/5000,x/5000])}return o};
for(const[n,rs]of Object.entries(LAND)){const ps=rs.map(line_);
  landL[n]=L.polygon(ps.map(p=>[p]),{pane:'land',interactive:false,className:'land'+(/澎湖|金門|連江/.test(n)?' isl':''),weight:.8,smoothFactor:.5}).addTo(map)}
L.polyline(COAST.map(line_),{pane:'coast',interactive:false,className:'coast',weight:1.3,smoothFactor:.5}).addTo(map);
for(const p of PLACES)if(p[5]===3&&!/^(新竹市|嘉義市)$/.test(p[0]))L.marker([p[4],p[3]],{pane:'names',interactive:false,keyboard:false,icon:L.divIcon({className:'cty',html:p[0].slice(0,2),iconSize:[34,18]})}).addTo(map);
{const r=L.canvas({pane:'dots',padding:.3});for(const c of C)if(c.x)L.circleMarker([c.y,c.x],{renderer:r,pane:'dots',interactive:false,stroke:false,radius:1.05,fillColor:'#c9fff4',fillOpacity:.5}).addTo(map)}
/* 掃描光：由北往南反覆掃過全台，放在字和事件的下面；掃到出事地點，圈圈跟著亮一下 */
const SCAN=5200,scanP=map.createPane('scan'),beam=el('div',{id:'beam'});scanP.style.zIndex=280;scanP.style.pointerEvents='none';scanP.append(el('div',{id:'scan'}));scanP.firstChild.append(beam);
function scanFit(){const s=scanP.firstChild,p=map.containerPointToLayerPoint([0,0]);L.DomUtil.setPosition(s,p);s.style.width=$('#map').clientWidth+'px';const h=$('#map').clientHeight-($('#feed').offsetHeight||0);s.style.height=h+'px';s.style.setProperty('--mh',h+'px')}
function scanHit(pos,H){const a=beam.getAnimations()[0];if(!a)return;const now=(a.currentTime||0)%SCAN;clues.forEach((c,i)=>{const at=Math.max(0,Math.min(1,pos[i].y/H))*SCAN;c.d.style.setProperty('--hit',Math.round((at-now+SCAN)%SCAN)+'ms')})}
map.on('move zoomend resize',scanFit);
const far=()=>document.body.classList.toggle('far',map.getZoom()<FAR);map.on('zoomend',far);

/* 全台剛好放滿地圖，讓出下面的上字區 */
function home(){const b=$('#map'),w=b.clientWidth,h=b.clientHeight;if(!w||!h)return;const f=$('#feed').offsetHeight||0;map.options.zoomSnap=.05;
  map.fitBounds([[21.86,w/h>.62?119.3:119.95],[25.34,122.08]],{paddingTopLeft:[12,innerWidth<=820?50:h>560?52:10],paddingBottomRight:[12,f+12],animate:false});map.options.zoomSnap=1;far()}

/* 出事地點：越急越大越亮。紅＝優先追，黃＝留意，其他安靜地亮著 */
const clueL=L.layerGroup().addTo(map),born=new Map();let clues=[];
function clueMap(l){
  clueL.clearLayers();clues=[];const hot={};
  for(const o of l.filter(o=>o.place&&o.s>=40).slice(0,40).reverse()){
    const lv=o.s>=80?'hi':o.s>=60?'mid':'lo',at=o.eq||o.place;if(o.place.c){const r={hi:2,mid:1,lo:0}[lv];hot[o.place.c]=Math.max(hot[o.place.c]||0,r)}
    if(nSeen&&!nSeen.has(o.id)&&!born.has(o.id))born.set(o.id,Date.now());
    const d=el('div',{className:'clue '+lv+(o.eq?' eq':'')+(Date.now()-(born.get(o.id)||0)<2e4?' born':'')}),t=el('span'),ln=el('s'),m=TW(o.at).slice(11,16);d.append(el('i'),el('i'),el('i'),ln);if(lv==='hi')d.append(el('u'));d.append(t);t.append(el('b',{textContent:m+(lv==='hi'?'　優先追':'')}),seg(short(o.title)));
    L.marker([at.y,at.x],{icon:L.divIcon({className:'',html:d,iconSize:[0,0]}),zIndexOffset:20000+Math.round(o.s*20),title:o.title,keyboard:false}).on('click',()=>act(o,o.place)).addTo(clueL);
    clues.unshift({o,d,t,lv,ln,at})}
  for(const[n,p]of Object.entries(landL)){const e=p.getElement();if(e){e.classList.toggle('hot',hot[n]===2);e.classList.toggle('warm',hot[n]===1)}}
  const n=[0,0,0];l.forEach(o=>n[o.s>=80?0:o.s>=60?1:2]++);$('#lvl').replaceChildren(...[['優先追','hi'],['留意','mid'],['其他','lo']].map(([t,c],i)=>{const d=el('div',{className:c+(n[i]?'':' zero')});d.append(el('b',{textContent:n[i]}),el('span',{textContent:t}));return d}));
  document.body.classList.toggle('alarm',l.some(o=>o.s>=80&&Date.now()-o.at<36e5&&!/返隊|完成|歸隊|排除/.test(o.st||'')));
  onAir();tags();feedSet(l)}
/* 地名牌自動找空位，不互相蓋住；放不下就只留光圈 */
function tags(){
  const hot=c=>c.o.s+(Date.now()-c.o.at<36e5?20:0);clues.sort((a,b)=>hot(b)-hot(a)); // 一小時內的先給名牌
  const W=$('#map').clientWidth,H=$('#map').clientHeight-($('#feed').offsetHeight||0),used=[];if(!W)return;scanFit();
  const pos=clues.map(c=>map.latLngToContainerPoint([c.at.y,c.at.x]));
  scanHit(pos,H);const M=$('#map').getBoundingClientRect();for(const e of['#lvl','#satBtn','#map .leaflet-control-zoom','#map .leaflet-control-attribution']){const r=document.querySelector(e)?.getBoundingClientRect();if(r?.width)used.push([r.left-M.left-6,r.top-M.top-6,r.right-M.left+6,r.bottom-M.top+6])}
  clues.slice(0,8).forEach((c,i)=>{if(c.lv!=='lo')used.push([pos[i].x-13,pos[i].y-13,pos[i].x+13,pos[i].y+13])});
  let left=W<420?3:W<620?5:7;
  clues.forEach((c,i)=>{const p=pos[i],w=c.t.offsetWidth,h=c.t.offsetHeight;let ok=false;
    if(left>0&&(c.lv!=='lo'||i<6)&&p.x>0&&p.x<W&&p.y>0&&p.y<H)for(const[x,y]of[[46,-h/2],[-w-46,-h/2],[40,-h-22],[-w-40,-h-22],[40,22],[-w-40,22],[84,-h/2],[-w-84,-h/2],[70,-h-46],[-w-70,-h-46],[70,46],[-w-70,46],[26,-h/2],[-w-26,-h/2],[-w/2,-h-26],[-w/2,26],[60,90],[-w-60,90],[110,20],[-w-110,20],[100,60],[-w-100,60]]){
      const b=[p.x+x,p.y+y,p.x+x+w,p.y+y+h];if(b[0]<4||b[1]<4||b[2]>W-4||b[3]>H-4||used.some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1]))continue;
      c.t.style.transform=`translate(${Math.round(x)}px,${Math.round(y)}px)`;
      const ex=x>0?x:x+w<0?x+w:0,ey=y>0?y:y+h<0?y+h:0;c.ln.style.width=Math.max(0,Math.hypot(ex,ey)-(c.lv==='hi'?22:8))+'px';c.ln.style.transform=`rotate(${Math.atan2(ey,ex)}rad) translateX(${c.lv==='hi'?22:8}px)`;used.push([b[0]-4,b[1]-4,b[2]+4,b[3]+4]);ok=true;left--;break}
    c.t.style.visibility=c.ln.style.visibility=ok?'visible':'hidden'});
  // 縣市名：被名牌蓋到、或彼此太近的先不寫
  const box=$('#map').getBoundingClientRect(),nm=[];for(const e of document.querySelectorAll('.cty')){const r=e.getBoundingClientRect(),b=[r.left-box.left,r.top-box.top,r.right-box.left,r.bottom-box.top];e.style.opacity=[...used,...nm].some(u=>b[0]<u[2]&&b[2]>u[0]&&b[1]<u[3]&&b[3]>u[1])?0:1;if(e.style.opacity==='1')nm.push([b[0]+1,b[1]+1,b[2]-1,b[3]-1])}}
map.on('zoomend moveend resize',tags);

/* 一直上字：一條條打出來，剛進來的插隊排最前面 */
let fL=[],fI=0,fNow=null,fT=0;const fNew=[];
function feedSet(l){const had=new Set(fL.map(o=>o.id)),was=fL.length;
  const t=l.slice().sort((a,b)=>b.at-a.at);fL=[...new Set([...t.slice(0,8),...t.filter(o=>o.s>=60&&Date.now()-o.at<6*36e5).slice(0,6)])];
  if(was)for(const o of fL)if(!had.has(o.id)&&Date.now()-o.first<15e4&&!fNew.some(x=>x.id===o.id))fNew.push(o);
  if(!fNow)feedGo();else if(fNew.length&&fNow&&!fNow.fresh){clearTimeout(fT);fT=setTimeout(feedGo,200)}}
function feedGo(){clearTimeout(fT);if(!fL.length){fNow=null;const li=el('li',{className:'now'}),b=el('button',{type:'button'});b.append(el('time',{textContent:TW(Date.now()).slice(11,16)}),el('span',{textContent:!nLast?'正在查詢…':LOCAL?'目前沒有查到重大突發，每分鐘自動再查':cloudAt?`到 ${TW(cloudAt).slice(11,16)} 為止沒有查到重大突發。要最快，請開電腦版`:'消防和防災通報暫時讀不到'}),el('small'));li.append(b);$('#feedL').replaceChildren(li);fT=setTimeout(feedGo,2e4);return}
  if(document.hidden){fT=setTimeout(feedGo,2000);return}
  const nu=fNew.shift(),o=nu||fL[fI++%fL.length],[tag,wait]=TAG[o.kind].split('，'),box=$('#feedL'),li=el('li',{className:(o.s>=80?'hi':o.s>=60?'mid':'')+(nu?' nu':'')}),b=el('button',{type:'button'}),x=el('span'),src=el('small',{textContent:tag+(wait?'，'+wait:'')});
  fNow={o,fresh:!!nu};b.append(el('time',{textContent:TW(o.at).slice(11,16)}),x,src);b.onclick=()=>o.place?act(o,o.place):(nCat=catOf(o)==='h'?'h':'',nOpen.add(o.id),paint(),newsPane(true));li.append(b);
  const up=o.log?.length?'有新進展：'+o.log.at(-1).s:o.why,full=[...(nu?'剛進來　':'')+o.title+(up?'。'+up:'')];b.setAttribute('aria-label',full.join(''));
  box.querySelector('.now')?.classList.remove('now');li.classList.add('now');box.append(li);while(box.children.length>3)box.firstChild.remove();
  let i=0;const step=()=>{if(!li.isConnected)return;i=calmly?full.length:i+1;x.textContent=full.slice(0,i).join('');if(i<full.length)fT=setTimeout(step,/[，。：]/.test(full[i-1])?130:42);else{li.classList.add('done');fT=setTimeout(feedGo,nu?6500:3600)}};step()}
new ResizeObserver(()=>{document.documentElement.style.setProperty('--fd',$('#feed').offsetHeight+'px')}).observe($('#feed'));
function short(t){t=t.replace(/（.*$/,'');return t.length>24?t.slice(0,23)+'…':t}
