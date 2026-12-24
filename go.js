'use strict';
begin();run();
new ResizeObserver(()=>{map.invalidateSize({pan:false,animate:false});const b=$('#map');if(!touched&&!me&&!cur&&!pick&&!$('#county').value)map.setView(HOME[0],b.clientWidth<420||b.clientHeight<700?7:8,{reset:true})}).observe($('#map'));
function start(){let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch{}const c=h==='sat'?SAT:h&&(C.find(c=>c.key===h)||C.find(c=>c.k+'~'+c.id===h));if(c&&c!==cur)show(c,true)}
start();addEventListener('hashchange',start);
