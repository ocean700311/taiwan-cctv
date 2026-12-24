'use strict';
begin();run();
function start(){let h='';try{h=decodeURIComponent(location.hash.slice(1))}catch{}const c=h&&C.find(c=>c.key===h);if(c&&c!==cur)show(c,true)}
start();addEventListener('hashchange',start);
