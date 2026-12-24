'use strict';
// 下載照片／錄影：主機允許的直接存；不允許的，電腦用「擷取這個分頁」並裁到只剩鏡頭畫面
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const PHONE=IOS||/Android/.test(navigator.userAgent),canTab=!PHONE&&!!(navigator.mediaDevices?.getDisplayMedia&&window.CropTarget&&window.MediaRecorder);
const sleep=t=>new Promise(r=>setTimeout(r,t));
let rec=null,busy=false;
const clean=()=>cur&&cur.open&&['img','snap'].includes(cur.mode);
function saveBar(c){
  const ok=['img','snap','frame','air'].includes(c.mode),way=ok&&(clean()||canTab);
  $('#save').hidden=!way;let t='';
  if(!ok)t=c.mode.startsWith('yt')?'YouTube 直播不提供下載，需要檔案請向這個頻道索取':c.mode==='link'?'這支只能在官方網站看，這裡沒辦法下載':'';
  else if(!way)t=c.mode==='snap'||c.mode==='air'?'這個機關不讓網頁直接存檔，請開啟原圖後長按儲存':PHONE?'這個機關不讓手機網頁直接存檔，請用手機內建的螢幕截圖或螢幕錄影，或改用電腦下載':'這個瀏覽器不能存這支畫面，請改用 Chrome 或 Edge';
  else t='要在新聞播出，請先取得提供單位同意';
  $('#saveNote').textContent=t;$('#saveNote').hidden=!t;
  const o=$('#saveRaw');o.hidden=way||!['snap','air'].includes(c.mode);o.href=c.mode==='air'?c.pic||c.off:c.url;
}
const two=n=>String(n).padStart(2,'0');
function fname(c,ext){const d=new Date();return`${c.county}_${c.name}_${d.getFullYear()}${two(d.getMonth()+1)}${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${ext}`.replace(/[\\/:*?"<>|\s]+/g,'_')}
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
  let st;
  try{st=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:'browser',frameRate:15},audio:false,preferCurrentTab:true,selfBrowserSurface:'include'})}
  catch{throw new Error('沒有按下允許，所以沒有存檔')}
  const i=scr.querySelector('img');scr.style.setProperty('--ar',i&&i.naturalWidth>1?i.naturalWidth/i.naturalHeight:16/9);
  document.body.classList.add('cap');
  const end=()=>{st.getTracks().forEach(t=>t.stop());document.body.classList.remove('cap')};
  try{
    const[tr]=st.getVideoTracks();
    try{await tr.cropTo(await CropTarget.fromElement(scr))}catch{throw new Error('請選「這個分頁」再按允許')}
    const v=el('video',{muted:true,playsInline:true,srcObject:st});await v.play();await sleep(700);
    if(!v.videoWidth)throw new Error('沒有擷取到畫面，請再試一次');
    return{w:v.videoWidth,h:v.videoHeight,draw:g=>g.drawImage(v,0,0,g.canvas.width,g.canvas.height),end,track:tr};
  }catch(e){end();throw e}
}
const board=s=>{const k=Math.min(1,1920/s.w),c=el('canvas');c.width=Math.round(s.w*k/2)*2;c.height=Math.round(s.h*k/2)*2;return c};
async function photo(){
  if(busy||rec||!cur)return;busy=true;const c=cur,b=$('#shot');b.classList.add('busy');b.textContent='存檔中…';let s;
  try{s=await source();const k=board(s);s.draw(k.getContext('2d'));s.end();
    const blob=await new Promise(r=>k.toBlob(r,'image/jpeg',.95));if(!blob)throw new Error('存檔失敗，請再試一次');await give(blob,fname(c,'jpg'))}
  catch(e){s?.end();toast(e.message)}
  busy=false;b.classList.remove('busy');b.textContent='下載照片';
}
async function record(){
  if(rec)return stopRec();
  if(busy||!cur)return;busy=true;const c=cur;let s;
  try{
    s=await source();if(cur!==c){s.end();busy=false;return}
    const k=board(s),g=k.getContext('2d');s.draw(g);
    const type=['video/mp4;codecs=avc1.640028','video/mp4','video/webm;codecs=vp9','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
    const m=new MediaRecorder(k.captureStream(15),{mimeType:type,videoBitsPerSecond:8e6}),parts=[],t0=Date.now();
    m.ondataavailable=e=>e.data.size&&parts.push(e.data);
    const say=()=>{const n=Math.floor((Date.now()-t0)/1000),t=`${two(Math.floor(n/60))}:${two(n%60)}`;$('#rec').textContent='停止並下載 '+t;$('#capTime').textContent='錄影中 '+t;if(n>=600)stopRec()};
    const a=setInterval(()=>s.draw(g),66),b=setInterval(say,500);
    m.onstop=()=>{clearInterval(a);clearInterval(b);s.end();document.body.classList.remove('recing');rec=null;$('#rec').textContent='錄影下載';$('#rec').classList.remove('on');$('#shot').disabled=false;
      const blob=new Blob(parts,{type:m.mimeType});blob.size?give(blob,fname(c,m.mimeType.includes('mp4')?'mp4':'webm')):toast('沒有錄到畫面，請再試一次')};
    if(s.track)s.track.onended=stopRec;
    m.start(1000);rec=m;$('#rec').classList.add('on');$('#shot').disabled=true;document.body.classList.add('recing');say();
  }catch(e){s?.end();toast(e.message)}
  busy=false;
}
function stopRec(){if(rec&&rec.state!=='inactive')rec.stop()}
for(const[id,f]of[['shot',photo],['rec',record],['capStop',stopRec]])document.getElementById(id).onclick=f;
