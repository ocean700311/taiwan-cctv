'use strict';
/* 附近畫面：把最近、能直接播的鏡頭並排播出來；沒畫面的自動換下一支 */
let wallKeep=false,wallAt=null,wallT=[],wallQ=[],wAway=0;
const PLAY=['img','snap','frame','yt','air'],FILE=location.protocol==='file:';
const canPlay=c=>PLAY.includes(c.mode)&&!noFile(c),noFile=c=>FILE&&c.mode==='frame'&&/bote\.gov\.taipei|cctvpingtung/.test(c.url); // 這兩個機關不給離線檔案嵌入
const wLater=(f,t)=>{if(wallT.length>900)wallT=wallT.slice(-300);wallT.push(setTimeout(f,t))};
function wallStop(){wallT.forEach(clearTimeout);wallT=[];const g=$('#wallGrid');g.querySelectorAll('img').forEach(i=>{i.onload=i.onerror=null;i.src='data:,'});g.replaceChildren()}
function wallClose(){wallStop();wallAt=null;$('#wall').hidden=true;document.body.classList.remove('wide')}
function nearCams(p,max=20){
  const near=C.filter(c=>c.x&&canPlay(c)).map(c=>[km(p,c),c]).filter(a=>a[0]<=max).sort((a,b)=>a[0]-b[0]);
  // 同一個路口常有四個方向，第一輪每個地點只拿一支，看得到的範圍比較大
  const first=[],rest=[],seen=new Set();
  for(const a of near.slice(0,120)){const k=a[1].x.toFixed(3)+a[1].y.toFixed(3);if(seen.has(k))rest.push(a);else{seen.add(k);first.push(a)}}
  return[...first.slice(0,30),...rest,...first.slice(30)]}
function wallOpen(p){wallAt={...p,list:nearCams(p)};wallDraw()}
function wallDraw(){
  const w=wallAt;if(!w)return;hideView();wallStop();$('#wall').hidden=false;$('#wall').scrollTop=0;
  $('#wallT').textContent=`離「${w.label}」最近的畫面`;$('#wallBig').textContent=document.body.classList.contains('wide')?'縮回右邊':'放大看';$('#wallS').replaceChildren(...social(w.q||w.label));
  wallQ=[...w.list];const wr=$('#wallRec');wr.hidden=!wallQ.length;shots=null;wr.textContent=LOCAL?'全部下載':canTab?'全部下載':'下載照片';
  if(!wallQ.length){$('#wallGrid').append(el('p',{className:'none',textContent:'20 公里內沒有能直接播的公開鏡頭，請看「找鏡頭」，或用上面的按鈕找現場畫面'}));$('#wallMore').hidden=true;return}
  wallFill(innerWidth<=820?4:6)}
function wallFill(n){for(let i=0;i<n&&wallQ.length;i++)wallTile(...wallQ.shift());$('#wallMore').hidden=!wallQ.length}
function wallTile(d,c,before=null,G=$('#wallGrid'),Q=wallQ){
  const f=el('figure'),s=el('div',{className:'tv'}),m=el('span',{className:'wait',textContent:'連線中…'}),b=el('button',{type:'button',className:'big'});
  f.cam=c;f.className=c.mode==='yt'?'yt':'';
  b.append(el('b',{textContent:c.name}),el('span',{textContent:[c.ap&&d<1?'就在這一帶':(c.ap?'約 ':'')+dist(d),c.county+c.town,c.mode==='yt'?'直播':c.mode==='air'||(c.k===4&&c.mode==='snap')?'定時照片':'即時'].join('　')}));
  b.onclick=()=>show(c,true);s.append(m);const cp=el('div',{className:'cp'});cp.append(b,dlBtn(c));f.append(s,cp);G.insertBefore(f,before);
  const on_=()=>f.isConnected,ok=()=>m.remove();
  const bad=()=>{if(!on_())return;const nx=Q.shift(),P=f.parentNode;if(nx){const at=f.nextSibling;f.remove();wallTile(...nx,at,P,Q)}else{m.className='wait off';m.textContent='現在沒有畫面';s.append(m)}};
  if(c.mode==='yt'&&FILE){m.className='wait off';m.replaceChildren(el('a',{href:'https://www.youtube.com/watch?v='+c.url,target:'_blank',rel:'noopener',textContent:'到 YouTube 看直播'}));return}
  if(c.mode==='yt'||c.mode==='frame'){const i=el('iframe',{title:c.name,allow:'autoplay; fullscreen'});i.onload=ok;i.src=c.mode==='yt'?`https://www.youtube.com/embed/${c.url}?autoplay=1&mute=1&playsinline=1`:c.url;s.prepend(i);fitTc(s,i);wLater(ok,9000);return}
  if(c.mode==='air'){let k=1;const i=el('img',{alt:c.name});i.onload=ok;i.onerror=()=>{if(++k>7)bad();else i.src=airUrl(c,flat()-k*6e5)};i.src=airUrl(c,flat()-6e5);s.prepend(i);return}
  if(c.mode==='snap'){
    const i=el('img',{alt:c.name});if(OPEN.test(c.url))i.crossOrigin='anonymous';s.prepend(i);let miss=0;
    const go=()=>{if(!on_())return;const n=new Image();if(i.crossOrigin)n.crossOrigin='anonymous';
      n.onload=()=>{if(!on_())return;miss=0;i.src=n.src;ok();wLater(go,c.k===4?20000:3000)};n.onerror=()=>{if(++miss>2)bad();else wLater(go,1500)};
      n.src=c.url+(c.url.includes('?')?'&':'?')+'t='+Date.now()};
    go();return}
  // 連續畫面：主機會自己斷線，留住最後一格再接回去
  const k=el('canvas'),g=k.getContext('2d');s.prepend(k);let i,seen=false,wait=0,tries=0,open=OPEN.test(c.url);
  const link=()=>{i?.remove();i=el('img',{alt:c.name});if(open)i.crossOrigin='anonymous';i.style.opacity=0;wait=0;i.onerror=()=>{if(open&&!seen){open=false;return link()}wait=1e9};i.src=c.url+(tries||seen?(c.url.includes('?')?'&':'?')+'_r='+Date.now():'');k.after(i)};
  const tick=()=>{if(!on_())return;
    if(i.naturalWidth>1){i.style.opacity=1;if(!seen)ok();seen=true;tries=0;wait=0;if(k.width!==i.naturalWidth){k.width=i.naturalWidth;k.height=i.naturalHeight}try{g.drawImage(i,0,0)}catch{}}
    else{wait+=500;const was=i.style.opacity==='1';if(was||wait>(seen?8000:12000)){if(!was&&++tries>(seen?3:0))return bad();link()}}
    wLater(tick,500)};
  link();tick()}
function hideView(){if(!$('#view').hidden){wallKeep=true;hide();wallKeep=false}}
$('#wallBig').onclick=()=>{$('#wallBig').textContent=document.body.classList.toggle('wide')?'縮回右邊':'放大看'};$('#wallMore').onclick=()=>wallFill(4);$('#wallStop').onclick=()=>stopRec();
// 切到別的視窗 8 秒後斷線，不佔機關頻寬；回來自動接上
document.addEventListener('visibilitychange',()=>{if(!wallAt||!$('#view').hidden)return;
  if(document.hidden){clearTimeout(wAway);wAway=setTimeout(()=>{wallStop();wAway=-1},8000)}else if(wAway===-1){wAway=0;wallDraw()}else clearTimeout(wAway)});

/* 社群與新聞：帶著同一組關鍵字開新分頁，用自己的帳號看 */
const SOC=[['臉書',q=>`https://www.facebook.com/search/posts?q=${q}`],['脆',q=>`https://www.threads.com/search?q=${q}&serp_type=default&filter=recent`],
  ['Google 找臉書＋脆',q=>`https://www.google.com/search?q=${q}%20(site%3Afacebook.com%20OR%20site%3Athreads.com)&tbs=qdr%3Ad`],
  ['IG',q=>`https://www.instagram.com/explore/search/keyword/?q=${q}`],['X',q=>`https://x.com/search?q=${q}&f=live`],['YouTube',q=>`https://www.youtube.com/results?search_query=${q}`],
  ['TikTok',q=>`https://www.tiktok.com/search?q=${q}`],['Dcard',q=>`https://www.dcard.tw/search?query=${q}`],['PTT',q=>`https://www.google.com/search?q=${q}%20site%3Aptt.cc&tbs=qdr%3Ad`],['Google 新聞',q=>`https://news.google.com/search?q=${q}%20when%3A1d&hl=zh-TW&gl=TW&ceid=TW%3Azh-Hant`]];
const socQ=q=>q.replace(/今天|今日|剛剛|剛才|現在|目前|請問|有沒有|幫我找|好比|附近/g,'').trim().slice(0,40);
function social(q){const k=encodeURIComponent(socQ(q)||q);return SOC.map(([n,f])=>el('a',{href:f(k),target:'_blank',rel:'noopener',textContent:n}))}
