// لودر Leaflet: اول نسخهٔ محلی، بعد چند CDN با تایم‌اوت کوتاه؛ اولین موفق برنده است.
  (function(){
    const V='1.9.4', withTimeout=(p,ms)=>Promise.race([p,new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),ms))]);
    const SOURCES=[
      {css:'vendor/leaflet/leaflet.css', js:'vendor/leaflet/leaflet.js'},
      {css:`https://cdnjs.cloudflare.com/ajax/libs/leaflet/${V}/leaflet.min.css`, js:`https://cdnjs.cloudflare.com/ajax/libs/leaflet/${V}/leaflet.min.js`},
      {css:`https://cdn.jsdelivr.net/npm/leaflet@${V}/dist/leaflet.css`, js:`https://cdn.jsdelivr.net/npm/leaflet@${V}/dist/leaflet.js`},
      {css:`https://unpkg.com/leaflet@${V}/dist/leaflet.css`, js:`https://unpkg.com/leaflet@${V}/dist/leaflet.js`}
    ];
    const loadCss=href=>new Promise((res,rej)=>{const l=document.createElement('link');l.rel='stylesheet';l.href=href;l.onload=res;l.onerror=rej;document.head.appendChild(l)});
    const loadJs=src=>new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)});
    window.NAVA_READY=(async()=>{
      for(const src of SOURCES){
        try{
          // CSS و JS همزمان بار می‌شوند تا زمان کل کمتر شود
          await Promise.all([withTimeout(loadCss(src.css),4000).catch(()=>{}), withTimeout(loadJs(src.js),6000)]);
          if(window.L) return;
        }catch(e){}
      }
      throw new Error('leaflet');
    })();
  })();
