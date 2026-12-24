'use strict';
/* 衛星雲圖：中央氣象署提供的向日葵衛星影像，每 10 分鐘一張，官方留 48 小時 */
const SAT={i:-1,id:'SAT',key:'sat',k:4,name:'衛星雲圖',county:'',town:'',vill:'',x:0,y:0,mode:'sat',url:'',by:'中央氣象署（日本向日葵衛星）',road:'',mile:'',dir:'',off:'https://www.cwa.gov.tw/V8/C/W/OBS_Sat.html',ap:0};
const AREA=[['TWI','台灣'],['LCC','東亞'],['FDK','全球']],LOOK=[['TRGB','彩色'],['IR1_CR','紅外線'],['IR1_MB','雲頂溫度']];
const satNow=()=>{const h=+TW(Date.now()).slice(11,13);return h>=7&&h<16?'TRGB':'IR1_CR'}; // 晚上彩色圖是黑的，改紅外線
let sArea='TWI',sLook=satNow();
const satUrl=t=>{const n=`${sArea}_${sLook}_${sArea==='TWI'&&sLook!=='TRGB'?800:1000}`,s=TW(t);return`https://www.cwa.gov.tw/Data/satellite/${n}/${n}-${s.slice(0,10)}-${s.slice(11,13)}-${s.slice(14,16)}.jpg`};
const satTime=t=>TW(t).slice(5,16).replace('T',' ').replace('-','/');
const satLoad=u=>new Promise(r=>{const n=new Image();n.onload=()=>r(n);n.onerror=()=>r(null);n.src=u});
function satPut(i,n,t){i.src=n.src;SAT.pic=n.src;SAT.t=t;$('#bt').value=TW(t).slice(0,16);live(satTime(t))}
async function sat(){
  const past=SAT.at!=null,first=past?SAT.at:flat()-6e5,i=el('img',{alt:'衛星雲圖'});$('#screen').prepend(i);satBar();
  $('#bt').min=TW(Date.now()-47*36e5).slice(0,16);$('#bt').max=TW(Date.now()).slice(0,16);
  for(let k=0;k<(past?3:9);k++){const t=first-k*6e5,n=await satLoad(satUrl(t));if(cur!==SAT||!i.isConnected)return;
    if(n){satPut(i,n,t);saveBar(SAT);if(!past)timers.push(setTimeout(()=>{if(cur===SAT&&!rec)play(SAT)},3e5));return}}
  msg(past?'這個時間沒有衛星圖，只能看最近 48 小時':'氣象署現在沒有新的衛星圖，等一下再試')}
async function satLoop(){
  const b=$('#sPlay'),end=SAT.t||flat()-12e5;stop();const i=el('img',{alt:'衛星雲圖動態'});$('#screen').prepend(i);msg('正在準備最近 3 小時的雲圖…',true);b.classList.add('busy');b.textContent='準備中';
  const L=(await Promise.all([...Array(19).keys()].map(k=>end-(18-k)*6e5).map(async t=>[await satLoad(satUrl(t)),t]))).filter(x=>x[0]);
  b.classList.remove('busy');b.textContent='播放前 3 小時';if(cur!==SAT||!i.isConnected)return false;
  $('#screen .msg')?.remove();if(L.length<3)return msg('這段時間的雲圖不夠，換一個時間試試'),false;
  let k=0;const go=()=>{if(cur!==SAT||!i.isConnected)return;satPut(i,...L[k]);const last=k===L.length-1;k=last?0:k+1;timers.push(setTimeout(go,last?1500:350))};go();return true}
function satBar(){
  const row=(L,now,set)=>{const d=el('div');L.forEach(([v,t])=>{const b=el('button',{type:'button',textContent:t});b.setAttribute('aria-pressed',v===now);b.onclick=()=>{set(v);play(SAT)};d.append(b)});return d};
  const p=el('button',{id:'sPlay',type:'button',textContent:'播放前 3 小時'});p.onclick=satLoop;
  $('#satBar').replaceChildren(row(AREA,sArea,v=>sArea=v),row(LOOK,sLook,v=>sLook=v),p);
  if(LOCAL){const s=el('button',{type:'button',id:'sSave',textContent:'把前 3 小時存成影片'});s.onclick=async()=>{s.classList.add('busy');s.textContent='製作影片中…';let r;try{r=await(await fetch('/api/sky',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({area:sArea,look:sLook,t:SAT.t||flat()-12e5})})).json()}catch{r={msg:'影片程式沒有回應，請重新打開監視台'}}s.classList.remove('busy');s.textContent='把前 3 小時存成影片';toast(r.ok?'影片存好了':r.msg);recState()};$('#satBar').append(s)}}
$('#satBtn').onclick=()=>{sLook=satNow();show(SAT)};
