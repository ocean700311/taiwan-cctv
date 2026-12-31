'use strict';
// 下載照片／錄影：主機允許的直接存；不允許的，電腦用「擷取這個分頁」並裁到只剩鏡頭畫面
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const PHONE=IOS||/Android/.test(navigator.userAgent),canTab=!PHONE&&!!(navigator.mediaDevices?.getDisplayMedia&&window.CropTarget&&window.MediaRecorder);
const sleep=t=>new Promise(r=>setTimeout(r,t));
let rec=null,busy=false;
const clean=()=>cur&&cur.open&&['img','snap'].includes(cur.mode);
// 電腦版監視台能直接存的：不經過瀏覽器的分享視窗，不用按允許
const direct=c=>LOCAL&&(canRec(c)||c.mode==='sat');
function saveBar(c){
  const ok=['img','snap','frame','air','sat'].includes(c.mode),way=ok&&(direct(c)||clean()||canTab);
  $('#save').hidden=!way;let t='';
  if(!ok)t=c.mode.startsWith('yt')?'YouTube 直播不提供下載，需要檔案請向這個頻道索取':c.mode==='link'?'這支只能在官方網站看，這裡沒辦法下載':'';
  else if(!way)t=c.mode==='snap'||c.mode==='air'||c.mode==='sat'?'這個機關不讓網頁直接存檔，請開啟原圖後長按儲存':PHONE?'這個機關不讓手機網頁直接存檔，請用手機內建的螢幕截圖或螢幕錄影，或改用電腦下載':'這個瀏覽器不能存這支畫面，請改用 Chrome 或 Edge';
  else t=(!direct(c)&&!clean()?'這支要先在跳出的視窗按「允許」才能存。':'')+'要在新聞播出，請先取得提供單位同意';
  $('#saveNote').textContent=t;$('#saveNote').hidden=!t;
  const o=$('#saveRaw');o.hidden=way||!['snap','air','sat'].includes(c.mode);o.href=c.mode!=='snap'?c.pic||c.off:c.url;
}
const two=n=>String(n).padStart(2,'0');
function fname(c,ext){const d=new Date();return`${c.county?c.county+'_':''}${c.name}_${d.getFullYear()}${two(d.getMonth()+1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext}`.replace(/[\\/:*?"<>|\s]+/g,'_')}
async function give(blob,name){
  const f=new File([blob],name,{type:blob.type.split(';')[0]});
  if(IOS&&navigator.canShare?.({files:[f]}))try{await navigator.share({files:[f]});return toast('完成')}catch(e){if(e.name==='AbortError')return toast('已取消存檔')}
  const a=el('a',{href:URL.createObjectURL(blob),download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
  toast(`已下載（${blob.size>1048576?(blob.size/1048576).toFixed(1)+' MB':Math.ceil(blob.size/1024)+' KB'}）`);
}
// 取得畫面來源：draw 會把目前畫面畫到指定畫布
async function source(){
  const scr=$('#screen');
  if(clean()){
    const pic=()=>{const i=scr.querySelector('img');return i&&i.naturalWidth>1?i:null},p=pic();
    if(!p)throw new Error('畫面還沒出來，等看到畫面再按一次');
    return{w:p.naturalWidth,h:p.naturalHeight,draw:g=>{const i=pic();if(i)g.drawImage(i,0,0,g.canvas.width,g.canvas.height)},end(){}};
  }
  if($('#screen .msg'))throw new Error('畫面還沒出來，等看到畫面再按一次');
  const i=scr.querySelector('img');return grab(scr,i&&i.naturalWidth>1?i.naturalWidth/i.naturalHeight:16/9,'cap')}
// 擷取這個分頁，只留下指定的那一塊
async function grab(scr,ar,cls){
  let st;
  try{st=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:15},audio:false,preferCurrentTab:true,selfBrowserSurface:'include'})}
  catch{throw new Error('沒有按下允許，所以沒有存檔')}
  scr.style.setProperty('--ar',ar);document.body.classList.add(cls);
  const end=()=>{st.getTracks().forEach(t=>t.stop());document.body.classList.remove(cls)};
  try{
    const[tr]=st.getVideoTracks();
    try{await tr.cropTo(await CropTarget.fromElement(scr))}catch{throw new Error('請選「這個分頁」再按允許')}
    const v=el('video',{muted:true,playsInline:true,srcObject:st});await v.play();await sleep(700);
    if(!v.videoWidth)throw new Error('沒有擷取到畫面，請再試一次');
    return{w:v.videoWidth,h:v.videoHeight,draw:g=>g.drawImage(v,0,0,g.canvas.width,g.canvas.height),end,track:tr};
  }catch(e){end();throw e}
}
const board=s=>{const k=Math.min(1,1920/s.w),c=el('canvas');c.width=Math.round(s.w*k/2)*2;c.height=Math.round(s.h*k/2)*2;return c};
const post=async(u,d)=>{try{return await(await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})).json()}catch{return{ok:0,msg:'監視台沒有回應，請重新打開監視台'}}};
const mmss=n=>`${two(Math.floor(n/60))}:${two(n%60)}`;
// 監視台直接存：kind 是 one（錄影）或 photo（照片）
async function direSave(c,kind){
  const b=$(kind==='one'?'#rec':'#shot'),other=$(kind==='one'?'#shot':'#rec'),word=b.textContent,mine=()=>cur===c,t0=Date.now();let id,ask=false;busy=true;
  const me={state:'recording',stop(){me.state='inactive';ask=true;if(id)post('/api/end',{id});if(mine()){b.textContent='存檔中…';b.classList.remove('on');b.classList.add('busy')}if(rec===me)rec=null}};
  b.classList.add('busy');b.textContent=kind==='one'?'連線中…':'存檔中…';other.disabled=true;
  const r=await post('/api/'+kind,{key:c.key,pic:c.pic});let d={s:'fail'},bad=0;
  if(r.ok){id=r.id;if(kind==='one'){rec=me;busy=false}
    if(ask)me.stop();
    while(1){
      try{const q=await fetch('/api/one/'+id);if(!q.ok)throw 0;d=await q.json();bad=0}catch{if(++bad>8){d={s:'fail'};break}}
      if(d.s==='done'||d.s==='fail')break;
      const w=Math.floor((Date.now()-t0)/1000);if(kind==='one'&&d.s==='wait'&&!ask&&mine()&&w>2)b.textContent=`連線中… ${w} 秒`;
      if(d.s==='rec'&&!ask&&mine()){b.classList.remove('busy');b.classList.add('on');b.textContent='停止並下載 '+mmss(d.t)}
      await sleep(400)}}
  if(rec===me)rec=null;if(kind==='photo'||!r.ok)busy=false;
  b.classList.remove('busy','on');b.textContent=word;other.disabled=false;
  if(!r.ok)return toast(r.msg);
  if(d.s!=='done')return toast(ask?'還沒錄到畫面就停止了，沒有存檔':'這支現在沒有畫面，沒有存到，請換一支');
  handOver(id,d);
}
// 在 Claude 視窗裡下載會多跳一個「另存」，改成直接打開資料夾並選好檔案；一般瀏覽器照常下載
function handOver(id,d){
  if(/Claude\//.test(navigator.userAgent))post('/api/open',{id});else{const a=el('a',{href:'/api/file/'+id,download:d.name});document.body.append(a);a.click();a.remove()}
  toast(`存好了（${d.size>1048576?(d.size/1048576).toFixed(1)+' MB':Math.ceil(d.size/1024)+' KB'}）`);recState();
}
/* 一鍵下載：每個畫面旁邊都有，按一下自動錄 30 秒、自動存好；再按一下就提早存 */
const DL=new Map(),DSEC=30,still=c=>c.mode==='air'||(c.k===4&&c.mode==='snap');
function dlBtn(c){
  if(c.mode.startsWith('yt'))return el('span',{className:'nodl',textContent:'不提供下載'});
  if(!direct(c)){const b=el('button',{type:'button',className:'dl in',textContent:'點進去存'});b.onclick=()=>show(c,true);return b}
  const b=el('button',{type:'button',className:'dl'});b.cam=c;b.onclick=()=>dlGo(c);dlSet(b);return b}
function dlSet(b){const c=b.cam,d=DL.get(c.key),p=still(c);b.classList.toggle('busy',!!d&&d.s!=='rec'&&d.s!=='done');b.classList.toggle('on',d?.s==='rec');b.classList.toggle('ok',d?.s==='done');
  b.textContent=!d?p?'下載照片':'下載影片':d.s==='rec'?`錄影中 ${d.left} 秒`:d.s==='done'?'已存好':d.s==='save'||p?'存檔中…':'連線中…'}
function dlPaint(){document.querySelectorAll('.dl').forEach(b=>b.cam&&dlSet(b));
  const L=[...DL.values()].filter(d=>d.s!=='done'),b=$('#recS');if(L.length&&!recRun){
    // 按鈕自己就在畫面上倒數，不必再浮一顆蓋住鏡頭名稱
    const on=new Set([...document.querySelectorAll('.dl')].filter(x=>x.cam&&x.checkVisibility()).map(x=>x.cam.key));b.hidden=[...DL].every(([k,d])=>d.s==='done'||on.has(k));b.classList.add('on');b.textContent=`正在下載 ${L.length} 支`+(L.some(d=>d.s==='rec')?`，剩 ${Math.max(...L.map(d=>d.left))} 秒`:'')}}
async function dlGo(c){
  const was=DL.get(c.key);if(was){if(was.s==='rec'){was.s='save';post('/api/end',{id:was.id});dlPaint()}return}
  const p=still(c),d={s:'wait',left:DSEC};DL.set(c.key,d);dlPaint();if(!p)toast('正在錄 30 秒，錄完自動存好');
  const r=await post(p?'/api/photo':'/api/one',{key:c.key,sec:DSEC});let q={s:'fail'},bad=0;
  if(r.ok){d.id=r.id;while(1){
    try{const x=await fetch('/api/one/'+r.id);if(!x.ok)throw 0;q=await x.json();bad=0}catch{if(++bad>8){q={s:'fail'};break}}
    if(q.s==='done'||q.s==='fail')break;
    if(d.s!=='save'&&q.s==='rec'){d.left=Math.max(0,DSEC-q.t);d.s=d.left?'rec':'save'}dlPaint();await sleep(400)}}
  if(q.s==='done'){d.s='done';dlPaint();handOver(r.id,q);await sleep(4000)}else{toast(r.ok?'這支現在沒有畫面，沒有存到，請換一支':r.msg);recState()}
  DL.delete(c.key);dlPaint();setTimeout(()=>{if(!DL.size&&!recRun&&!rec)$('#recS').hidden=true},6000)}
async function photo(){
  if(busy||rec||!cur)return;if(direct(cur))return direSave(cur,'photo');busy=true;const c=cur,b=$('#shot');b.classList.add('busy');b.textContent='存檔中…';let s;
  try{s=await source();const k=board(s);s.draw(k.getContext('2d'));s.end();
    const blob=await new Promise(r=>k.toBlob(r,'image/jpeg',.95));if(!blob)throw new Error('存檔失敗，請再試一次');await give(blob,fname(c,'jpg'))}
  catch(e){s?.end();toast(e.message)}
  busy=false;b.classList.remove('busy');b.textContent='下載照片';
}
async function record(){
  if(rec)return stopRec();
  if(busy||!cur)return;if(direct(cur))return cur===SAT?$('#sSave').click():direSave(cur,'one');busy=true;const c=cur;let s;
  try{
    s=await source();if(cur!==c){s.end();busy=false;return}
    if(c===SAT&&!await satLoop())throw new Error('這段時間的雲圖不夠，換一個時間試試');
    roll(s,fname(c,''),c===SAT?1e9:600);if(c===SAT)setTimeout(stopRec,18*350+1700);
  }catch(e){s?.end();toast(e.message)}
  busy=false;
}
// 真正開始錄：name 是檔名（不含副檔名），max 是最長秒數
function roll(s,name,max,note='錄影中'){
    const k=board(s),g=k.getContext('2d');s.draw(g);
    const type=['video/mp4;codecs=avc1.640028','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    const m=new MediaRecorder(k.captureStream(15),{mimeType:type,videoBitsPerSecond:8e6}),parts=[],t0=Date.now();
    m.ondataavailable=e=>e.data.size&&parts.push(e.data);
    const say=()=>{const n=Math.floor((Date.now()-t0)/1000),t=`${two(Math.floor(n/60))}:${two(n%60)}`;$('#rec').textContent='停止並下載 '+t;$('#capTime').textContent=$('#wallTime').textContent=note+' '+t;if(n>=max)stopRec()};
    const a=setInterval(()=>s.draw(g),66),b=setInterval(say,500);
    m.onstop=()=>{clearInterval(a);clearInterval(b);s.end();document.body.classList.remove('recing');rec=null;$('#rec').textContent='錄影下載';$('#rec').classList.remove('on');$('#shot').disabled=false;
      const blob=new Blob(parts,{type:m.mimeType});blob.size?give(blob,name+(m.mimeType.includes('mp4')?'mp4':'webm')):toast('沒有錄到畫面，請再試一次')};
    if(s.track)s.track.onended=stopRec;
    m.start(1000);rec=m;$('#rec').classList.add('on');$('#shot').disabled=true;document.body.classList.add('recing');say();
}
/* 附近畫面一次存下來：電腦錄成一段並排影片；手機把能存的存成照片 */
let shots=null;
async function wallSave(){
  const b=$('#wallRec'),n0=wallAt.label;if(rec||busy)return;
  if(canTab){busy=true;let s;try{$('#wall').scrollTop=0;s=await grab($('#wallGrid'),1.5,'wcap');roll(s,fname({county:'附近畫面',name:n0},''),60,'正在錄下附近畫面')}catch(e){s?.end();toast(e.message)}busy=false;return}
  if(shots){const f=shots;shots=null;b.textContent='下載照片';
    if(navigator.canShare?.({files:f}))try{await navigator.share({files:f});return toast('完成')}catch(e){if(e.name==='AbortError')return toast('已取消存檔')}
    for(const x of f){await give(x,x.name);await sleep(500)}return}
  busy=true;b.classList.add('busy');b.textContent='存檔中…';
  // 直接拿牆上正在播的那一格，不另外連線
  const L=(await Promise.all([...document.querySelectorAll('#wallGrid figure')].filter(f=>['img','snap'].includes(f.cam.mode)&&OPEN.test(f.cam.url)).map(f=>new Promise(r=>{try{
    const i=f.querySelector('.tv canvas,.tv img'),W=i.naturalWidth||i.width,H=i.naturalHeight||i.height;if(f.querySelector('.wait')||W<9)return r(null);
    const k=el('canvas',{width:W,height:H});k.getContext('2d').drawImage(i,0,0);k.toBlob(x=>r(x&&new File([x],fname(f.cam,'jpg'),{type:'image/jpeg'})),'image/jpeg',.95)}catch{r(null)}})))).filter(Boolean);
  busy=false;b.classList.remove('busy');b.textContent='下載照片';
  if(!L.length)return toast('附近這幾支不讓手機直接存，請用手機的螢幕錄影');
  shots=L;b.textContent=`存這 ${L.length} 張`;toast('照片準備好了，再按一次就存')}
function stopRec(){if(rec&&rec.state!=='inactive')rec.stop()}
for(const[id,f]of[['shot',photo],['rec',record],['capStop',stopRec]])document.getElementById(id).onclick=f;
