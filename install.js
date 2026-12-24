'use strict';
// 安裝成 App：能直接跳安裝視窗就跳，不能的給對應裝置的步驟
let ask=null;const UA=navigator.userAgent,solo=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
if(solo()||FILE)$('#install').hidden=true;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e});
addEventListener('appinstalled',()=>{$('#install').hidden=true;ask=null;toast('已安裝，之後從桌面或主畫面打開')});
function steps(){
  const inApp=/Line\/|FBAN|FBAV|Instagram/.test(UA),and=/Android/.test(UA);
  if(inApp)return['用手機瀏覽器打開',['按右上角或右下角的選單',`選「用${IOS?' Safari ':'預設瀏覽器'}開啟」`,'打開後再按一次「安裝」']];
  if(IOS)return['裝到 iPhone／iPad',['按瀏覽器的「分享」（方框加向上箭頭；找不到就先按「⋯」）','往下找「加入主畫面」','按「加入」，主畫面就有圖示']];
  if(and)return['裝到 Android 手機',['按右上角「⋮」','選「安裝應用程式」或「加到主畫面」','按「安裝」，主畫面就有圖示']];
  if(/Safari/.test(UA)&&!/Chrome|Chromium|Edg/.test(UA))return['裝到 Mac',['按螢幕最上方的「檔案」','選「加入 Dock」','按「加入」，Dock 就有圖示']];
  if(/Firefox/.test(UA))return['裝到電腦',['用 Chrome 或 Edge 打開這個網頁','再按一次「安裝」']];
  return['裝到電腦',['按網址列右邊的安裝圖示（螢幕加向下箭頭）','沒看到就按右上角「⋮」，找「安裝」','按「安裝」，就會有自己的視窗和圖示']];
}
$('#install').onclick=async()=>{
  if(ask){const a=ask;ask=null;a.prompt();const r=await a.userChoice;if(r.outcome==='accepted')$('#install').hidden=true;return}
  const[t,l]=steps();$('#howT').textContent=t;$('#howL').replaceChildren(...l.map(x=>el('li',{textContent:x})));$('#how').showModal();
};
$('#howClose').onclick=()=>$('#how').close();
if(!FILE&&'serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});

if(FILE)$('#getFile').hidden=true;
