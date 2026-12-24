'use strict';
begin();run();
function start(){let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch{}const c=h==='sat'?SAT:h&&(C.find(c=>c.key===h)||C.find(c=>c.k+'~'+c.id===h));if(c&&c!==cur)show(c,true)}
start();addEventListener('hashchange',start);
