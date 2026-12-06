window.NAVA_READY.then(()=>{
(() => {
  const $ = id => document.getElementById(id);
  const CFG = window.NAVA_CONFIG || {};
  const mapCfg = CFG.map || {};
  const serviceCfg = CFG.services || {};
  const colorCfg = CFG.colors || {};
  const gpsCfg = CFG.gps || {};
  const navCfg = CFG.navigation || {};
  const appCfg = CFG.app || {};
  const setText = (selector, value) => { const el=document.querySelector(selector); if(el && value != null) el.textContent=value; };
  document.title = appCfg.pageTitle || document.title;
  const descriptionMeta=document.querySelector('meta[name=description]'); if(descriptionMeta && appCfg.description) descriptionMeta.content=appCfg.description;
  setText('.brand b', appCfg.name); setText('.brand small', appCfg.tagline); setText('.logo', CFG.icons?.logo ?? appCfg.logoText);
  const rootStyle=document.documentElement.style;
  if(colorCfg.primary) rootStyle.setProperty('--cyan',colorCfg.primary);
  if(colorCfg.secondary) rootStyle.setProperty('--blue',colorCfg.secondary);
  if(colorCfg.accent) rootStyle.setProperty('--pink',colorCfg.accent);
  if(colorCfg.background) rootStyle.setProperty('--bg',colorCfg.background);
  if(colorCfg.panel) rootStyle.setProperty('--panel',colorCfg.panel);
  if(colorCfg.text) rootStyle.setProperty('--text',colorCfg.text);
  if(colorCfg.muted) rootStyle.setProperty('--muted',colorCfg.muted);
  if(navCfg.arrowColor) rootStyle.setProperty('--nav-arrow',navCfg.arrowColor);
  const iconCfg=CFG.icons || {};
  for(const [id,key] of [['locBtn','locate'],['zoomIn','zoomIn'],['zoomOut','zoomOut'],['followBtn','follow'],['fullBtn','fullscreen']]){const el=$(id);if(el && iconCfg[key]){const svg=el.querySelector('svg');if(!svg)el.textContent=iconCfg[key];}}
  const center=mapCfg.initialCenter || [35.7,51.4];
  const map = L.map('map',{zoomControl:false,minZoom:mapCfg.minZoom ?? 3,maxZoom:mapCfg.maxZoom ?? 20}).setView(center,mapCfg.initialZoom ?? 12);
  const tileCfg=mapCfg.tiles || {};
  const mapMaxZoom = mapCfg.maxZoom ?? 20;
  // maxNativeZoom: کاشی‌ها تا زوم بومی‌شان دریافت می‌شوند و بالاتر از آن بزرگ‌نمایی می‌شوند (بدون ناپدید شدن نقشه)
  const makeTile=(key)=>{const item=tileCfg[key];if(!item?.url)return null;const opts={...(item.options||{})};opts.maxNativeZoom=opts.maxZoom??19;opts.maxZoom=mapMaxZoom;opts.updateWhenIdle=true;opts.keepBuffer=opts.keepBuffer??2;opts.updateWhenZooming=false;return L.tileLayer(item.url,opts)};
  const layers = {};
  for(const key of Object.keys(tileCfg)){if(key==='labels')continue;const l=makeTile(key);if(l)layers[key]=l;}
  // لایهٔ برچسب‌ها فقط روی تصویر ماهواره‌ای قرار می‌گیرد (حالت ترکیبی)
  const labelsLayer = tileCfg.labels?.url ? makeTile('labels') : null;
  if(layers.satellite && labelsLayer) layers.hybrid = L.layerGroup([layers.satellite, labelsLayer]);
  if(!layers.normal && Object.keys(layers).length===0) layers.normal = L.tileLayer('', {});
  let activeMap=loadLocal('nava_map_layer',mapCfg.defaultLayer || 'normal'); if(!layers[activeMap]) activeMap=mapCfg.defaultLayer || 'normal'; if(!layers[activeMap]) activeMap=Object.keys(layers)[0]; layers[activeMap].addTo(map);
  document.querySelectorAll('[data-map]').forEach(b=>{b.classList.toggle('active',b.dataset.map===activeMap);if(!layers[b.dataset.map])b.style.display='none'});
  // پنهان کردن نشانگر بارگذاری وقتی کاشی‌های اولیه آمدند؛ اگر خطا زیاد باشد، پیام واضح
  {const loadingEl=$('mapLoading');let tileErrors=0;
   const hideLoading=()=>{if(loadingEl){loadingEl.classList.add('done')}};
   const first=layers[activeMap];
   first.once('load',hideLoading);
   setTimeout(hideLoading,9000);
   first.on('tileerror',()=>{tileErrors++;if(tileErrors===12&&loadingEl){loadingEl.textContent='کاشی‌های نقشه بارگذاری نمی‌شوند؛ اتصال اینترنت یا فیلتر سرویس نقشه را بررسی کن';loadingEl.classList.remove('done');loadingEl.style.display='flex'}});
   first.on('load',()=>{tileErrors=0});
  }
  let fromPoint=null,toPoint=null,fromMarker=null,toMarker=null,routeLayers=[],routes=[],selectedRoute=0,mode='car',pickMode=null,watchId=null,lastPosition=null,currentSpeed=0,navigating=false,navTimer=null,stepIndex=0,trafficOn=false;
  let routeProgress=0,followPosition=true,navMarker=null,currentHeading=0,previousFix=null,lastAnnouncedStep=-1,distanceToTurn=0;
  let progressIndex=0,lastFixAt=0,lastAccuracy=0,offRouteCount=0,lastRerouteAt=0,wakeLock=null,rejectedFixes=0,rerouting=false,watchdogTimer=null;
  let favorites=loadLocal('nava_favorites',[]);
  let history=loadLocal('nava_history',[]);
  let poiLayer=L.layerGroup().addTo(map);
  const icon=(color)=>L.divIcon({className:'',html:`<div style="width:16px;height:16px;border:3px solid white;border-radius:50%;background:${color};box-shadow:0 2px 12px #0009"></div>`,iconSize:[16,16],iconAnchor:[8,8]});
  function toast(msg){$('toast').textContent=msg;$('toast').style.display='block';clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').style.display='none',2800)}
  function saveLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{toast('ذخیره‌سازی مرورگر در دسترس نیست');return false}}
  function loadLocal(key,fallback){try{const value=JSON.parse(localStorage.getItem(key)||'null');return value??fallback}catch{return fallback}}
  // پوسته و لایهٔ نقشه بعد از بستن صفحه هم حفظ می‌شوند.
  const themeBtn=$('themeBtn');
  function applyTheme(theme){
    document.body.classList.toggle('nava-light',theme==='light');
    if(themeBtn){themeBtn.textContent=theme==='light'?'☾ حالت شب':'☀ حالت روز';themeBtn.setAttribute('aria-pressed',theme==='light'?'true':'false')}
    const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=theme==='light'?'#eef3f6':'#080d18';
  }
  applyTheme(loadLocal('nava_theme','dark'));
  themeBtn?.addEventListener('click',()=>{const next=document.body.classList.contains('nava-light')?'dark':'light';applyTheme(next);try{localStorage.setItem('nava_theme',next)}catch{}});
  function setPoint(which,ll,label){
    if(which==='from'){fromPoint=ll;if(fromMarker)map.removeLayer(fromMarker);fromMarker=L.marker(ll,{icon:icon(CFG.markers?.origin || colorCfg.primary || '#0aa88f')}).addTo(map).bindPopup('مبدأ');}
    else{toPoint=ll;if(toMarker)map.removeLayer(toMarker);toMarker=L.marker(ll,{icon:icon(CFG.markers?.destination || colorCfg.accent || '#ef6c79')}).addTo(map).bindPopup('مقصد');}
    if(label)$(which).value=label;
  }
  async function reverse(ll){try{let r=await fetch(`${serviceCfg.reverseGeocoding || 'https://nominatim.openstreetmap.org/reverse'}?format=jsonv2&accept-language=fa&lat=${ll.lat}&lon=${ll.lng}`);let d=await r.json();return d.display_name||'مکان انتخاب‌شده'}catch{return 'مکان انتخاب‌شده'}}
  async function geocode(q,signal){const base=serviceCfg.geocodingSearch || 'https://nominatim.openstreetmap.org/search';let r=await fetch(`${base}?format=jsonv2&limit=6&accept-language=fa&q=${encodeURIComponent(q)}`,{signal});if(!r.ok)throw Error('geocode');return await r.json()}
  function debounce(fn,ms){let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms)}}
  function setupSearch(which){
    const input=$(which),box=$(which+'Suggest');let ctrl=null;
    input.addEventListener('input',debounce(async()=>{
      const q=input.value.trim();
      if(q.length<3){box.style.display='none';if(ctrl)ctrl.abort();return}
      if(ctrl)ctrl.abort();ctrl=new AbortController();
      try{
        const items=await geocode(q,ctrl.signal);
        if(input.value.trim()!==q)return; // پاسخ قدیمی را نشان نده
        box.innerHTML='';
        items.forEach(item=>{let b=document.createElement('button');b.textContent=item.display_name;b.onclick=()=>{let ll=L.latLng(+item.lat,+item.lon);setPoint(which,ll,item.display_name);map.setView(ll,15);box.style.display='none'};box.appendChild(b)});
        box.style.display=items.length?'block':'none';
      }catch(e){if(e.name!=='AbortError')toast('جست‌وجو فعلاً در دسترس نیست')}
    },450));
  }
  setupSearch('from');setupSearch('to');
  document.querySelectorAll('[data-pick]').forEach(b=>b.onclick=()=>{pickMode=b.dataset.pick;toast(pickMode==='from'?'نقطه مبدأ را روی نقشه انتخاب کن':'نقطه مقصد را روی نقشه انتخاب کن')});
  map.on('click',async e=>{if(!pickMode)return;let p=pickMode;setPoint(p,e.latlng,'در حال دریافت نام مکان...');pickMode=null;let name=await reverse(e.latlng);$(p).value=name});
  $('locBtn').onclick=()=>locate(true);
  function locate(center){
    if(!navigator.geolocation){toast('مرورگر از مکان‌یابی پشتیبانی نمی‌کند');return}
    toast('در حال دریافت موقعیت دقیق GPS...')
    navigator.geolocation.getCurrentPosition(async pos=>{
      const c=pos.coords;
      const accuracy=Number(c.accuracy)||Infinity;
      // موقعیت‌های خیلی تقریبی (مثلاً مکان‌یابی بر اساس IP یا داده قدیمی) را به‌عنوان مکان فعلی قبول نکن.
      if(accuracy>(gpsCfg.initialMaxAccuracyMeters ?? 100)){
        toast(`موقعیت دقیق نیست (خطا حدود ${Math.round(accuracy)} متر). GPS و دسترسی مکان را بررسی کن و دوباره بزن.`)
        return;
      }
      const ll=L.latLng(c.latitude,c.longitude);
      lastPosition=ll;lastAccuracy=accuracy;$('gpsAccuracy').textContent=`دقت GPS حدود ${Math.round(accuracy)} متر`;lastFixAt=Date.now();startWatch();
      setPoint('from',ll,'در حال تشخیص آدرس دقیق...')
      if(center) map.setView(ll,17);
      const name=await reverse(ll);
      $('from').value=name;
      if(center) map.setView(ll,17);
      toast(`موقعیت فعلی پیدا شد · دقت حدود ${Math.round(accuracy)} متر`);
    },err=>{
      const messages={
        1:'دسترسی مکان‌یابی رد شده؛ اجازه Location را برای سایت فعال کن.',
        2:'موقعیت GPS در دسترس نیست؛ GPS و سرویس مکان دستگاه را روشن کن.',
        3:'دریافت موقعیت بیش از حد طول کشید؛ دوباره تلاش کن.'
      };
      toast(messages[err.code]||'مکان‌یابی ناموفق بود؛ دوباره تلاش کن');
    },{
      enableHighAccuracy:gpsCfg.enableHighAccuracy ?? true,
      maximumAge:gpsCfg.maximumAge ?? 0,
      timeout:gpsCfg.initialTimeoutMs ?? 25000
    });
  }
  $('zoomIn').onclick=()=>map.zoomIn();$('zoomOut').onclick=()=>map.zoomOut();
  $('swapBtn').onclick=()=>{let p=fromPoint;fromPoint=toPoint;toPoint=p;let a=$('from').value;$('from').value=$('to').value;$('to').value=a;if(fromMarker&&toMarker){let x=fromMarker.getLatLng();fromMarker.setLatLng(toMarker.getLatLng());toMarker.setLatLng(x)}};
  $('collapseBtn').onclick=()=>{$('panel').classList.toggle('collapsed')};
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-mode]').forEach(x=>x.classList.remove('active'));b.classList.add('active');mode=b.dataset.mode;if(mode==='transit')toast('حمل‌ونقل عمومی از طریق سرویس نقشه بیرونی باز می‌شود')});
  document.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-map]').forEach(x=>x.classList.remove('active'));b.classList.add('active');Object.values(layers).forEach(l=>map.removeLayer(l));activeMap=b.dataset.map;layers[activeMap].addTo(map);try{localStorage.setItem('nava_map_layer',JSON.stringify(activeMap))}catch{}});
  $('routeBtn').onclick=async()=>{
    if(!fromPoint||!toPoint){toast('مبدأ و مقصد را مشخص کن');return}
    if(mode==='transit'){let url=`https://www.google.com/maps/dir/?api=1&origin=${fromPoint.lat},${fromPoint.lng}&destination=${toPoint.lat},${toPoint.lng}&travelmode=transit`;window.open(url,'_blank');toast('مسیر حمل‌ونقل عمومی در نقشه گوگل باز شد');return}
    await getRoutes();
  };
  async function getRoutes(silent){
    clearRoutes();$('routeBtn').textContent='در حال محاسبه مسیر...';$('routeBtn').disabled=true;
    try{
      let coords=`${fromPoint.lng},${fromPoint.lat};${toPoint.lng},${toPoint.lat}`;
      if(mode==='car'){
        let r=await fetch(`${serviceCfg.carRouting || 'https://router.project-osrm.org/route/v1/driving'}/${coords}?overview=full&geometries=geojson&steps=true&alternatives=${CFG.routing?.alternatives ?? 3}`);
        let d=await r.json();if(d.code!=='Ok')throw Error('route');
        routes=d.routes.map((x,i)=>({coords:x.geometry.coordinates.map(c=>[c[1],c[0]]),distance:x.distance,duration:x.duration,steps:x.legs[0].steps,source:'OSRM'}));
      }else{
        let costing=mode==='foot'?'pedestrian':'bicycle';
        let r=await fetch(serviceCfg.walkingCyclingRouting || 'https://valhalla1.openstreetmap.de/route',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({locations:[{lat:fromPoint.lat,lon:fromPoint.lng},{lat:toPoint.lat,lon:toPoint.lng}],costing,units:'kilometers',language:'fa-IR',directions_options:{units:'kilometers'}})});
        let d=await r.json();if(!d.trip)throw Error('route');
        let shape=decodePolyline(d.trip.legs[0].shape,6);
        routes=[{coords:shape,distance:d.trip.summary.length*1000,duration:d.trip.summary.time,steps:d.trip.legs[0].maneuvers.map(m=>({name:m.instruction||'ادامه مسیر',distance:m.length*1000,duration:m.time})),source:'Valhalla'}];
      }
      routes.forEach(annotateRoute);if(!routes.length)throw Error('empty');
      selectedRoute=0;progressIndex=0;offRouteCount=0;drawRoutes();showRouteInfo();$('results').style.display='block';$('panelStartDock').classList.add('visible');
      if(!silent)history.unshift({from:$('from').value,to:$('to').value,mode,date:new Date().toLocaleString('fa-IR')});history=history.slice(0,20);saveLocal('nava_history',history);
      if(!silent)map.fitBounds(L.latLngBounds(routes[0].coords),{padding:[50,50]});
    }catch(e){console.error(e);toast('محاسبه مسیر ناموفق بود؛ سرویس عمومی ممکن است موقتاً قطع باشد')}
    finally{$('routeBtn').textContent='پیدا کردن بهترین مسیر';$('routeBtn').disabled=false}
  }
  function decodePolyline(str,precision){let index=0,lat=0,lng=0,coordinates=[],factor=Math.pow(10,precision);while(index<str.length){let result=1,shift=0,b;do{b=str.charCodeAt(index++)-63-1;result+=b<<shift;shift+=5}while(b>=0x1f);lat+=(result&1)?~(result>>1):(result>>1);result=1;shift=0;do{b=str.charCodeAt(index++)-63-1;result+=(b&0x1f)<<shift;shift+=5}while(b>=0x1f);lng+=(result&1)?~(result>>1):(result>>1);coordinates.push([lat/factor,lng/factor])}return coordinates}
  // فاصلهٔ تجمعی هر نقطهٔ مسیر از ابتدا؛ برای پیدا کردن پیشرفت سریع و دقیق
  function annotateRoute(r){const c=r.coords;r.cum=[0];for(let i=1;i<c.length;i++)r.cum.push(r.cum[i-1]+distanceMeters({lat:c[i-1][0],lng:c[i-1][1]},{lat:c[i][0],lng:c[i][1]}));r.geomLength=r.cum[r.cum.length-1]||0;return r}
  function clearRoutes(){routeLayers.forEach(l=>map.removeLayer(l));routeLayers=[];routes=[];$('results').style.display='none';$('panelStartDock').classList.remove('visible')}
  function drawRoutes(){routes.forEach((r,i)=>{let l=L.polyline(r.coords,{color:i===selectedRoute?(CFG.routing?.routeColor || colorCfg.route || '#0aa88f'):(colorCfg.alternateRoute || '#9aa9ad'),weight:i===selectedRoute?(CFG.routing?.selectedRouteWidth ?? 8):(CFG.routing?.alternateRouteWidth ?? 4),opacity:i===selectedRoute?(CFG.routing?.selectedRouteOpacity ?? 1):(CFG.routing?.alternateRouteOpacity ?? .58),lineCap:'round',lineJoin:'round'}).addTo(map);l.on('click',()=>{selectedRoute=i;drawRoutes();showRouteInfo()});routeLayers.push(l)})}
  function fmtDist(m){return m>=1000?(m/1000).toFixed(1)+' km':Math.round(m)+' m'}
  function fmtTime(s){let m=Math.round(s/60);return m<60?m+' دقیقه':Math.floor(m/60)+' ساعت و '+m%60+' دقیقه'}
  function showRouteInfo(){let r=routes[selectedRoute];$('distance').textContent=fmtDist(r.distance);$('duration').textContent=fmtTime(r.duration);$('arrival').textContent=Math.round(currentSpeed)+' km/h';$('routeCount').textContent=routes.length+' مسیر';$('routeList').innerHTML='';routes.forEach((x,i)=>{let b=document.createElement('button');b.className='route-card '+(i===selectedRoute?'selected':'');b.innerHTML=`<span><b>${i===0?'مسیر پیشنهادی':`مسیر جایگزین ${i}`}</b><small>${fmtDist(x.distance)} · ${fmtTime(x.duration)}</small></span><b>${i===selectedRoute?'✓':'›'}</b>`;b.onclick=()=>{selectedRoute=i;drawRoutes();showRouteInfo();$('panelStartDock').classList.add('visible')};$('routeList').appendChild(b)})}
  $('startNav').onclick=()=>{
    if(!routes.length)return;
    navigating=true;stepIndex=0;routeProgress=0;progressIndex=0;offRouteCount=0;followPosition=true;lastAnnouncedStep=-1;
    document.body.classList.add('navigating');
    $('followBtn').classList.add('active');
    $('navbox').style.display='block';
    $('panel').classList.add('collapsed');
    $('driveScreen').setAttribute('aria-hidden','false');
    $('driveModeLabel').textContent=mode==='foot'?'راهنمای پیاده‌روی':mode==='bike'?'راهنمای دوچرخه':'راهنمای خودرو';
    $('driveInstruction').textContent='در حال آماده‌سازی راهنما…';
    $('driveTurnDistance').textContent='در حال دریافت موقعیت GPS';
    $('driveStreet').textContent=$('to').value || 'مقصد انتخاب‌شده';
    if(lastPosition){
      ensureNavMarker(lastPosition);
      map.setView(lastPosition,Math.max(map.getZoom(),navCfg.followZoom ?? 17),{animate:true});
    }else if(routes[selectedRoute]?.coords?.length){
      // Until a real GPS fix arrives, center the route start but do not draw a fake user arrow.
      const first=routes[selectedRoute].coords[0];
      map.setView(first,navCfg.followZoom ?? 17,{animate:true});
      $('driveTurnDistance').textContent='منتظر دریافت موقعیت GPS';
    }
    setTimeout(()=>map.invalidateSize(),120);
    if(watchId===null)startWatch();requestWakeLock();
    if(lastPosition)updateNavigationProgress();
    lastAnnouncedStep=stepIndex;
    speakCurrent();
    toast('راهنمای زنده فعال شد');
  };
  function stopNavigation(){
    navigating=false;releaseWakeLock();document.body.classList.remove('navigating');
    $('panel').classList.remove('collapsed');
    $('navbox').style.display='none';$('followBtn').classList.remove('active');
    $('navProgress').style.width='0%';$('navPercent').textContent='۰٪';
    if(navTimer)clearInterval(navTimer);
    if(navMarker){map.removeLayer(navMarker);navMarker=null}
    setTimeout(()=>map.invalidateSize(),500);
    toast('راهنمای مسیر متوقف شد');
  }
  $('stopNav').onclick=stopNavigation;
  $('driveEnd').onclick=stopNavigation;
  $('driveClose').onclick=stopNavigation;
  $('driveSound').onclick=()=>speakCurrent();
  $('driveRepeat').onclick=()=>speakCurrent();
  $('driveRecenter').onclick=()=>{
    followPosition=true;$('followBtn').classList.add('active');
    if(lastPosition)map.panTo(lastPosition,{animate:true});
  };
  $('speakBtn').onclick=speakCurrent;
  function renderTurnIcon(s){
    const mod=s?.maneuver?.modifier||'';
    const type=s?.maneuver?.type||'';
    let path='M24 40V8 M14 18l10-10 10 10';
    if(mod.includes('left'))path='M39 39V26c0-7-5-12-12-12H9 M20 4 9 14l11 10';
    else if(mod.includes('right'))path='M9 39V26c0-7 5-12 12-12h12 M24 4l10 10-10 10';
    else if(mod==='uturn'||type==='uturn')path='M34 38V21c0-8-4-12-10-12s-10 4-10 12v4 M7 18l7 8 7-8';
    else if(type==='roundabout'||type==='rotary')path='M24 39V31c-10 0-15-6-15-13S15 5 24 5s15 6 15 13 M31 11l8 7-8 7';
    $('driveTurnIcon').innerHTML=`<svg viewBox="0 0 48 48" aria-hidden="true"><path d="${path}"/></svg>`;
  }
  function stepInstruction(s){
    if(!s)return 'مسیر را ادامه بده';
    if(s.maneuver?.instruction)return s.maneuver.instruction;
    if(s.instruction)return s.instruction;
    if(s.name && !s.maneuver)return s.name;
    const mod=s.maneuver?.modifier||'';
    const type=s.maneuver?.type||'';
    const words={
      'left':'به چپ بپیچ','right':'به راست بپیچ','slight left':'کمی به چپ متمایل شو',
      'slight right':'کمی به راست متمایل شو','sharp left':'به‌شدت به چپ بپیچ',
      'sharp right':'به‌شدت به راست بپیچ','uturn':'دور بزن','straight':'مستقیم ادامه بده'
    };
    if(type==='arrive')return 'به مقصد رسیدی';
    if(type==='roundabout'||type==='rotary')return 'وارد میدان شو و خروجی مشخص‌شده را بگیر';
    return words[mod] || (type==='depart'?'حرکت را آغاز کن':'مسیر را ادامه بده');
  }
  function speakText(text){
    if(!('speechSynthesis' in window))return;
    speechSynthesis.cancel();
    const u=new SpeechSynthesisUtterance(text);u.lang='fa-IR';u.rate=1;
    speechSynthesis.speak(u);
  }
  function speakCurrent(){
    const steps=routes[selectedRoute]?.steps||[];
    const s=steps[Math.min(stepIndex,steps.length-1)];
    const text=stepInstruction(s);
    $('navInstruction').textContent=text;
    $('navSub').textContent=`مرحله ${Math.min(stepIndex+1,steps.length||1)} از ${steps.length||1}`;
    $('driveInstruction').textContent=text;
    renderTurnIcon(s);
    $('driveStreet').textContent=s?.name && s.name!==text?s.name:($('to').value||'مقصد انتخاب‌شده');
    $('driveTurnDistance').textContent=distanceToTurn>0?'تا مانور بعدی '+fmtDist(distanceToTurn):'راهنمای مسیر';
    speakText(text);
  }
  function startWatch(){
    if(!navigator.geolocation||watchId!==null)return;
    lastFixAt=Date.now();
    watchId=navigator.geolocation.watchPosition(pos=>{
      const c=pos.coords;
      const acc=Number(c.accuracy);
      // GPS کم‌دقت نباید مکان فعلی را جابه‌جا کند یا سرعت اشتباه نشان دهد؛ فقط شمارش می‌شود تا هشدار نشان داده شود.
      if(!Number.isFinite(acc)||acc>(gpsCfg.watchMaxAccuracyMeters ?? 60)){rejectedFixes++;return}
      rejectedFixes=0;lastFixAt=Date.now();lastAccuracy=acc;$('gpsAccuracy').textContent=`دقت GPS حدود ${Math.round(acc)} متر`;
      const nextFix=L.latLng(c.latitude,c.longitude);
      const priorFix=lastPosition;
      lastPosition=nextFix;
      currentSpeed=Math.max(0,(c.speed||0)*3.6);
      $('speed').textContent=Math.round(currentSpeed);
      $('driveSpeed').textContent=Math.round(currentSpeed);
      if(Number.isFinite(c.heading) && c.heading>=0 && currentSpeed>1){
        currentHeading=c.heading;
      }else if(priorFix && currentSpeed>1){
        const moved=distanceMeters(priorFix,nextFix);
        if(moved>2)currentHeading=bearingBetween(priorFix,nextFix);
      }
      if(navigating)updateNavigationProgress();
    },err=>{
      if(err&&err.code===1)toast('برای به‌روزرسانی مکان، اجازه Location را فعال کن');
    },{enableHighAccuracy:gpsCfg.enableHighAccuracy ?? true,maximumAge:gpsCfg.maximumAge ?? 0,timeout:gpsCfg.watchTimeoutMs ?? 20000});
    if(!watchdogTimer)watchdogTimer=setInterval(checkSignal,2000);
  }
  // هشدار وضعیت سیگنال: اگر مدتی فیکس معتبر نیامده باشد، به راننده/کاربر گفته می‌شود
  function checkSignal(){
    if(!navigating)return;
    if(Date.now()-lastFixAt>(navCfg.staleFixMs ?? 12000)){
      $('driveTurnDistance').textContent='سیگنال GPS ضعیف یا قطع است؛ به فضای باز برو';
      $('navSub').textContent='منتظر موقعیت GPS';
    }else if(rejectedFixes>=5){
      $('driveTurnDistance').textContent='دقت GPS پایین است؛ منتظر بهبود دقت…';
    }
  }
  // صفحه در حین ناوبری روشن بماند (Screen Wake Lock)
  async function requestWakeLock(){try{if('wakeLock' in navigator&&!wakeLock){wakeLock=await navigator.wakeLock.request('screen');wakeLock.addEventListener('release',()=>{wakeLock=null})}}catch{}}
  function releaseWakeLock(){try{wakeLock&&wakeLock.release()}catch{}wakeLock=null}
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&navigating)requestWakeLock()});

  function distanceMeters(a,b){
    const R=6371000,rad=x=>x*Math.PI/180;
    const dLat=rad(b.lat-a.lat),dLon=rad(b.lng-a.lng);
    const x=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLon/2)**2;
    return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));
  }
  function bearingBetween(a,b){
    const rad=x=>x*Math.PI/180,deg=x=>((x*180/Math.PI)+360)%360;
    const p1=rad(a.lat),p2=rad(b.lat),dl=rad(b.lng-a.lng);
    return deg(Math.atan2(Math.sin(dl)*Math.cos(p2),Math.cos(p1)*Math.sin(p2)-Math.sin(p1)*Math.cos(p2)*Math.cos(dl)));
  }
  function ensureNavMarker(ll){
    if(!ll)return;
    const markerIcon=L.divIcon({
      className:'nava-user-arrow',
      html:'<span class="arrow-halo"></span><span class="arrow-core"><svg viewBox="0 0 24 24"><path d="M12 2 20 21l-8-4-8 4 8-19Z"/></svg></span>',
      iconSize:[46,46],iconAnchor:[23,23]
    });
    if(!navMarker)navMarker=L.marker(ll,{icon:markerIcon,interactive:false,zIndexOffset:2000}).addTo(map);
    else navMarker.setLatLng(ll);
    const arrow=navMarker.getElement()?.querySelector('.arrow-core');
    if(arrow && currentSpeed>1)arrow.style.transform=`rotate(${currentHeading}deg)`;
  }
  function updateNavigationProgress(){
    const route=routes[selectedRoute];if(!route?.coords?.length||!lastPosition)return;
    const coords=route.coords,cum=route.cum||[0],last=coords.length-1;
    const nearestIn=(from,to)=>{let bi=from,bd=Infinity;for(let i=from;i<=to;i++){const d=distanceMeters(lastPosition,{lat:coords[i][0],lng:coords[i][1]});if(d<bd){bd=d;bi=i}}return[bi,bd]};
    // جست‌وجو فقط در بازهٔ جلوی موقعیت قبلی؛ اگر خیلی دور باشیم، کل مسیر بررسی می‌شود
    let [best,min]=nearestIn(Math.max(0,progressIndex-20),Math.min(last,progressIndex+600));
    if(min>150)[best,min]=nearestIn(0,last);
    progressIndex=best;
    const geomLen=route.geomLength||cum[last]||1;
    routeProgress=Math.max(0,Math.min(1,(cum[best]||0)/geomLen));
    const percent=Math.max(0,Math.min(100,Math.round(routeProgress*100)));
    $('navProgress').style.width=percent+'%';
    $('navPercent').textContent=percent.toLocaleString('fa-IR')+'٪';
    const remaining=Math.max(0,route.distance*(1-routeProgress));
    $('navRemaining').textContent='باقی‌مانده: '+fmtDist(remaining);
    $('driveProgress').style.width=percent+'%';
    $('drivePercent').textContent=percent.toLocaleString('fa-IR')+'٪';
    $('driveRemaining').textContent='تا مقصد: '+fmtDist(remaining);
    $('driveDistance').textContent=fmtDist(remaining);
    const etaSeconds=currentSpeed>2?(remaining/(currentSpeed/3.6)):route.duration*(1-routeProgress);
    $('driveEta').textContent=fmtTime(etaSeconds);
    ensureNavMarker(lastPosition);
    if(followPosition){map.panTo(lastPosition,{animate:true,duration:.38})}
    // خروج از مسیر: اگر چند فیکس پیاپی دور از مسیر باشند، مسیر جدید از همین نقطه محاسبه می‌شود
    const offThreshold=Math.max(navCfg.offRouteMeters ?? 60,Math.min(150,lastAccuracy*1.5));
    offRouteCount=min>offThreshold?offRouteCount+1:0;
    if(offRouteCount>=3&&!rerouting&&navCfg.reroute!==false&&Date.now()-lastRerouteAt>(navCfg.rerouteCooldownMs ?? 20000)){
      lastRerouteAt=Date.now();offRouteCount=0;rerouting=true;
      toast('از مسیر خارج شدی؛ مسیر جدید محاسبه می‌شود');
      fromPoint=lastPosition;
      getRoutes(true).then(()=>{if(navigating&&routes.length)speakCurrent()}).catch(()=>{}).finally(()=>{rerouting=false});
      return;
    }
    const steps=route.steps||[];
    if(steps.length){
      const travelled=route.distance*routeProgress;
      let cumulative=0,nextIndex=Math.min(stepIndex,steps.length-1),nextDistance=0;
      for(let i=0;i<steps.length;i++){
        cumulative+=Math.max(0,Number(steps[i].distance)||0);
        if(i>0 && cumulative>=travelled+5){nextIndex=i;nextDistance=Math.max(0,cumulative-travelled);break}
        if(i===steps.length-1){nextIndex=i;nextDistance=0}
      }
      stepIndex=nextIndex;distanceToTurn=nextDistance;
      const instruction=stepInstruction(steps[stepIndex]);
      $('driveInstruction').textContent=instruction;
      renderTurnIcon(steps[stepIndex]);
      $('navInstruction').textContent=instruction;
      $('driveTurnDistance').textContent=nextDistance>0?'تا پیچ بعدی '+fmtDist(nextDistance):(percent>=99?'به مقصد رسیدی':'مسیر را ادامه بده');
      $('driveStreet').textContent=steps[stepIndex]?.name||$('to').value||'مسیر انتخاب‌شده';
      if(stepIndex!==lastAnnouncedStep && stepIndex>0){
        lastAnnouncedStep=stepIndex;
        if(nextDistance<(navCfg.announceWithinMeters ?? 250))speakText(instruction);
      }
    }
    if(percent>=99&&min<45){
      $('navInstruction').textContent='به مقصد رسیدی';
      $('driveInstruction').textContent='به مقصد رسیدی';
      $('driveTurnDistance').textContent='سفر با موفقیت به پایان رسید';
      $('navSub').textContent='مسیر با موفقیت به پایان رسید';
    }
  }
  $('followBtn').onclick=()=>{
    followPosition=!followPosition;
    $('followBtn').classList.toggle('active',followPosition);
    if(followPosition&&lastPosition)map.panTo(lastPosition,{animate:true});
    toast(followPosition?'دنبال‌کردن موقعیت روشن شد':'دنبال‌کردن موقعیت خاموش شد');
  };
  function toggleFullscreen(){
    if(!document.fullscreenElement){document.documentElement.requestFullscreen?.().catch(()=>toast('تمام‌صفحه در این مرورگر پشتیبانی نمی‌شود'))}
    else document.exitFullscreen?.();
    setTimeout(()=>map.invalidateSize(),250);
  }
  $('fullBtn').onclick=toggleFullscreen;$('fullPanelBtn').onclick=toggleFullscreen;
  $('clearBtn').onclick=()=>{
    if(navigating)$('stopNav').click();
    clearRoutes();poiLayer.clearLayers();
    if(fromMarker){map.removeLayer(fromMarker);fromMarker=null}
    if(toMarker){map.removeLayer(toMarker);toMarker=null}
    fromPoint=null;toPoint=null;$('from').value='';$('to').value='';
    $('navProgress').style.width='0%';$('navRemaining').textContent='باقی‌مانده: —';
    toast('مبدأ، مقصد و مسیر پاک شدند');
  };
  $('copyCoordsBtn').onclick=async()=>{
    if(!fromPoint){toast('ابتدا مبدأ یا موقعیت فعلی را مشخص کن');return}
    const value=`${fromPoint.lat.toFixed(6)}, ${fromPoint.lng.toFixed(6)}`;
    try{await navigator.clipboard.writeText(value);toast('مختصات مبدأ کپی شد')}
    catch{toast(value)}
  };
  $('panel').querySelector('.panel-head').addEventListener('click',()=>{
    if(window.innerWidth<=700)$('panel').classList.toggle('collapsed');
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('modal').style.display==='grid')$('modal').style.display='none';
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='l'){e.preventDefault();locate(true)}
  });
  window.addEventListener('resize',()=>setTimeout(()=>map.invalidateSize(),180));

  $('shareBtn').onclick=shareLocation;
  async function shareLocation(){let ll=lastPosition||fromPoint;if(!ll){toast('ابتدا مکان فعلی را پیدا کن');return}let url=`${serviceCfg.googleMapsShare || 'https://www.google.com/maps?q='}${ll.lat},${ll.lng}`;if(navigator.share){try{await navigator.share({title:'موقعیت من در NAVA',text:'موقعیت من:',url})}catch{}}else{await navigator.clipboard.writeText(url);toast('لینک موقعیت کپی شد')}}
  $('savePlace').onclick=()=>{
    if(!toPoint){toast('مقصدی برای ذخیره انتخاب نشده');return}
    const name=$('to').value.trim()||'مکان ذخیره‌شده';
    const duplicate=favorites.some(f=>Math.abs(f.lat-toPoint.lat)<0.00001&&Math.abs(f.lng-toPoint.lng)<0.00001);
    if(duplicate){toast('این مقصد قبلاً ذخیره شده');return}
    favorites.unshift({name,lat:toPoint.lat,lng:toPoint.lng,createdAt:Date.now()});
    favorites=favorites.slice(0,50);saveLocal('nava_favorites',favorites);toast('مقصد به مکان‌های ذخیره‌شده اضافه شد');
  };
  function showModal(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').style.display='grid'}
  $('closeModal').onclick=()=>$('modal').style.display='none';
  function renderFavorites(){
    const html=favorites.length?favorites.map((f,i)=>`<div class="list-item"><span>${escapeHtml(f.name)}</span><span class="list-actions"><button onclick="window.navaGo(${i})">نمایش روی نقشه</button><button class="danger-mini" onclick="window.navaDeleteFavorite(${i})" aria-label="حذف ${escapeHtml(f.name)}">حذف</button></span></div>`).join(''):'هنوز مکانی ذخیره نکردی';
    showModal('مکان‌های ذخیره‌شده',html);
  }
  $('favoritesBtn').onclick=renderFavorites;
  window.navaDeleteFavorite=i=>{if(!favorites[i])return;favorites.splice(i,1);saveLocal('nava_favorites',favorites);renderFavorites();toast('مکان حذف شد')};
  $('historyBtn').onclick=()=>{
    const html=history.length?`<div class="modal-toolbar"><button class="danger-mini" onclick="window.navaClearHistory()">پاک کردن همه تاریخچه</button></div>`+history.map((h,i)=>`<div class="list-item"><span>${escapeHtml(h.from)} ← ${escapeHtml(h.to)}<br><small>${escapeHtml(h.date||'')}</small></span><small>${escapeHtml(h.mode||'')}</small></div>`).join(''):'هنوز مسیری ثبت نشده';
    showModal('تاریخچه مسیرها',html);
  };
  window.navaClearHistory=()=>{history=[];saveLocal('nava_history',history);$('modalBody').textContent='تاریخچه پاک شد';toast('تاریخچه مسیرها پاک شد')};
  window.navaGo=i=>{let f=favorites[i];if(!f)return;setPoint('to',L.latLng(f.lat,f.lng),f.name);map.setView([f.lat,f.lng],15);$('modal').style.display='none'};
  $('helpBtn').onclick=()=>showModal('راهنمای سریع NAVA',`
    <div class="help-list">
      <p><b>/</b> رفتن به کادر مقصد</p>
      <p><b>Ctrl + Enter</b> محاسبه مسیر</p>
      <p><b>L</b> پیدا کردن موقعیت فعلی</p>
      <p><b>Esc</b> بستن پنجره‌ها و پیشنهادها</p>
      <p>برای انتخاب مبدأ یا مقصد، دکمه «انتخاب روی نقشه» را بزن و سپس نقطه را لمس کن.</p>
      <p>سرعت و دقت GPS فقط با دریافت موقعیت معتبر نمایش داده می‌شود. زمان مسیر تخمینی است و ترافیک زنده در این نسخه فعال نیست.</p>
    </div>`);
  document.addEventListener('keydown',e=>{
    const tag=document.activeElement?.tagName;
    if(e.key==='Escape'){$('modal').style.display='none';$('fromSuggest').style.display='none';$('toSuggest').style.display='none';return}
    if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(tag)){e.preventDefault();$('to').focus()}
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){$('routeBtn').click()}
    if(e.key.toLowerCase()==='l'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA'].includes(tag))locate(true);
  });
  function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
  document.querySelectorAll('[data-poi]').forEach(b=>b.onclick=()=>searchPOI(b.dataset.poi));
  async function searchPOI(type){let center=lastPosition||map.getCenter(),tags={restaurant:'amenity=restaurant',fuel:'amenity=fuel',cafe:'amenity=cafe',hospital:'amenity=hospital'};poiLayer.clearLayers();toast('در حال جست‌وجوی مکان‌های اطراف...');let query=`[out:json][timeout:15];(node[${tags[type]}](around:${serviceCfg.nearbyRadiusMeters ?? 2500},${center.lat},${center.lng});way[${tags[type]}](around:${serviceCfg.nearbyRadiusMeters ?? 2500},${center.lat},${center.lng}););out center 15;`;try{let r=await fetch((serviceCfg.nearbyPlaces || 'https://overpass-api.de/api/interpreter')+'?data='+encodeURIComponent(query));let d=await r.json();let n=0;d.elements.forEach(x=>{let lat=x.lat||x.center?.lat,lon=x.lon||x.center?.lon;if(!lat||!lon)return;let name=x.tags?.name||'مکان بدون نام';L.marker([lat,lon]).addTo(poiLayer).bindPopup(escapeHtml(name));n++});toast(n?`${n} مکان پیدا شد`:'مکانی در نزدیکی پیدا نشد')}catch{toast('سرویس مکان‌های اطراف موقتاً در دسترس نیست')}}
  $('trafficBtn').onclick=()=>{trafficOn=!trafficOn;toast(trafficOn?'ترافیک زنده به سرویس اختصاصی نیاز دارد؛ فعلاً فعال نیست':'نمایش ترافیک خاموش است')};
  // مکان‌یابی خودکار هنگام باز شدن صفحه حذف شد تا نقطه اشتباه بی‌اجازه انتخاب نشود.
  startWatch();
  // Single-file build: no manifest or service-worker sidecar is required.
})();
}).catch(()=>{const m=document.getElementById('mapLoading');if(m){m.textContent='کتابخانهٔ نقشه بارگذاری نشد؛ اتصال اینترنت یا فیلتر را بررسی کن';m.style.display='flex'}});
