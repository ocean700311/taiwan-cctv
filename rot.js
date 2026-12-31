'use strict';
/* 輪播：左邊頭條和右邊現場畫面一直換地方。先在背後把下一處的畫面接好才換，不會出現空白
   新進來的插到最前面；優先追的停久一點、每隔一處就回來；小案件過 90 分鐘退場；使用者自己點開的畫面不動 */
const ROT=14e3,HOLD=35e3,RSH=new Map(),rSeen=new Map(),rBad=new Map();let rL=[],rNow=null,rNext=null,rCut=null,rEnd=0,rOff=false,leadLi=null;
const over_=o=>/返隊|完成|歸隊|離開|排除/.test(o.st||''),rBig=o=>o.s>=80&&Date.now()-o.at<36e5;
const TOUR=['高雄市','基隆廟口','臺中車站','新竹市','花蓮市','臺北車站','日月潭','臺南市','合歡山','宜蘭市','墾丁','嘉義市'];let tourL=null;
const tour=()=>tourL??=TOUR.map(n=>{const p=places(n)[0];return p&&{id:'H'+n,title:n+'現場',tour:n,kind:'o',s:0,at:0,q:n,place:toSpot(p)}}).filter(Boolean);
function rotSet(show_){
  const now=Date.now(),at=new Set(),ev=show_.filter(o=>o.place&&!over_(o)&&o.s>=40&&now-o.at<(o.s>=60?6*36e5:54e5)).filter(o=>{const k=o.place.x.toFixed(2)+o.place.y.toFixed(2);return!at.has(k)&&at.add(k)}).slice(0,8);
  rL=nCat||!nLast||ev.length>2?ev:[...ev,...tour()].slice(0,10); // 有 3 件以上突發就只播突發
  const nu=ev.find(o=>o.s>=60&&nSeen&&!rSeen.has(o.id)&&now-o.first<15e4);if(nu&&rNow&&rCut?.id!==nu.id&&rNext?.o.id!==nu.id){rCut=nu;rNext=null}
  if(rNow&&!rL.some(o=>o.id===rNow.id))rEnd=0;
  if(!rL.length&&leadLi){leadLi.remove();leadLi=rNow=null}}
function rotPick(){
  if(rCut){const o=rCut;rCut=null;o.cut=1;return o}
  const now=Date.now(),l=rL.filter(o=>o.id!==rNow?.id&&!(now-rBad.get(o.id)<3e5)),big=l.find(rBig);
  return big&&!(rNow&&rBig(rNow))?big:l.sort((a,b)=>(rSeen.get(a.id)||0)-(rSeen.get(b.id)||0))[0]} // 沒播過的先，再來是最久沒播的
const wallFree=()=>innerWidth>=1200&&!rOff&&!cur&&!rec&&!DL.size&&(!wallAt||wallAt.auto)&&!(Date.now()-wallAt?.pin<9e4)&&!/\b(wide|wcap)\b/.test(document.body.className);
async function rotPrep(o){
  const p=rNext={o,done:false},s=(shotOf(o,RSH),RSH.get(o.id)),pic=(async()=>{s.good=0;while(s.L.length&&!s.good)await shotGo(s,3)})();
  if(wallFree()){const q=nearCams(o.place).filter(([,c])=>['img','snap'].includes(c.mode)),g=el('div',{hidden:true});p.list=[...q];p.q=q;p.g=g;$('#wall').append(g);for(let i=0;i<4&&q.length;i++)wallTile(...q.shift(),null,g,q)}
  await pic;for(let k=0;p.g&&k<20&&[...p.g.children].filter(f=>!f.querySelector('.wait')).length<3;k++)await sleep(200);
  p.ok=s.good&&s.L.length>0;p.s=s;p.done=true;if(!p.ok)rBad.set(o.id,Date.now());if(rNext!==p||!p.ok){drop(p.g);if(rNext===p)rNext=null}}
const drop=g=>{g?.querySelectorAll('img').forEach(i=>{i.onload=i.onerror=null;i.src='data:,'});g?.remove()};
function rotShow(p){
  const o=rL.find(x=>x.id===p.o.id)||p.o,big=rBig(o),box=$('#news'),was=leadLi?.offsetHeight||0,li=leadCard(o,p.s);
  rNext=null;rNow=o;rSeen.set(o.id,Date.now());const stay=big?HOLD:ROT;rEnd=Date.now()+stay;li.style.setProperty('--stay',stay+'ms');
  if(leadLi)leadLi.replaceWith(li);else $('#newsL').prepend(li);leadLi=li;if(was&&box.scrollTop>was)box.scrollTop+=li.offsetHeight-was;
  if(p.g){if(wallFree()&&p.g.isConnected){const g=$('#wallGrid'),old=[...g.children];wallAt={x:o.place.x,y:o.place.y,label:o.tour||o.place.n,q:o.q||o.place.n,auto:1,list:p.list};$('#wallT').textContent=`離「${wallAt.label}」最近的畫面`;
      $('#wallS').replaceChildren(...social(wallAt.q));$('#wallBig').textContent='放大看';const r=$('#wallRec');r.hidden=false;r.textContent=LOCAL?'全部下載':canTab?'全部下載':'下載照片';shots=null;
      old.forEach(f=>f.querySelectorAll('img').forEach(i=>{i.onload=i.onerror=null;i.src='data:,'}));g.replaceChildren(...p.g.children);p.g.remove();wallQ=p.q;$('#wallMore').hidden=!wallQ.length;$('#wall').hidden=false}
    else drop(p.g)}
  tourAt(o);onAir()}
/* 沒有突發時，地圖用冷色標出正在巡視的地方，跟黃色、紅色的突發分開 */
let tourM=null;function tourAt(o){tourM?.remove();tourM=null;if(!o.tour)return;const d=el('div',{className:'spot'});d.append(el('i'),el('span',{textContent:'現場 '+o.tour}));tourM=L.marker([o.place.y,o.place.x],{interactive:false,keyboard:false,icon:L.divIcon({className:'',html:d,iconSize:[0,0]}),zIndexOffset:9000}).addTo(map)}
function leadCard(o,s){let li;
  if(o.tour){li=el('li',{className:'lead'});const b=el('button',{type:'button',className:'pri',textContent:'看附近畫面'}),bar=el('div',{className:'ca'}),tx=el('div',{className:'tx'}),ct=el('div',{className:'ct'});b.onclick=()=>act(o,o.place);bar.append(b);ct.append(el('em',{textContent:'各地現場'}));tx.append(ct,el('h3',{textContent:o.title}),el('p',{textContent:rL.some(x=>!x.tour)?'這是各地巡視畫面，突發事件會輪流播':'目前沒有查到突發，輪流看各地畫面'}));li.append(tx,bar)}
  else li=card(o,true);
  li.prepend(s.n);shotTx(s);if(s.c&&direct(s.c))li.querySelector('.ca .pri')?.after(dlBtn(s.c));li.append(el('i',{className:'stay'}));return li}
/* 地圖上標出現在播的是哪一處 */
function onAir(){for(const c of clues)c.d.classList.toggle('now',c.o.id===rNow?.id)}
setInterval(()=>{
  if(wallAt?.until<Date.now()&&!cur&&!rec&&!DL.size)wallClose();
  if(document.hidden||cur&&innerWidth<=820||!rL.length||rNow&&DL.size||rNow&&nOpen.has(rNow.id))return;
  if(!rNext){const o=rotPick();if(o)rotPrep(o)}else if(rNext.done&&(Date.now()>=rEnd||rNext.o.cut))rotShow(rNext)},400);
/* 點了右欄就先停 90 秒給你看；按關閉就不再自動打開 */
$('#wall').addEventListener('pointerdown',e=>{if(wallAt?.auto&&!e.target.closest('#wallClose')){wallAt.pin=Date.now();delete wallAt.until}});
$('#wallClose').onclick=()=>{if(wallAt?.auto&&!wallAt.until)rOff=true;wallClose()};
document.addEventListener('visibilitychange',()=>{if(document.hidden){drop(rNext?.g);rNext=null}});
