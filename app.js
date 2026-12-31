const $=id=>document.getElementById(id),cv=$('map'),cx=cv.getContext('2d'),say=t=>$('status').textContent=t;
let job=null,img=null,view={k:1,x:0,y:0},mode='pan',here=null;
const world=p=>({x:job.x0+p.x*job.mpp,y:job.y0+p.y*job.mpp}),geo=p=>toLL(job.o,world(p).x,world(p).y);
const ll=p=>{const g=geo(p);return `${g.lat.toFixed(7)}, ${g.lon.toFixed(7)}`};
function db(write,val){return new Promise((ok,no)=>{const q=indexedDB.open('fieldmapper',1);q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onerror=()=>no(q.error);
  q.onsuccess=()=>{const s=q.result.transaction('s',write?'readwrite':'readonly').objectStore('s'),r=write?s.put(val,'job'):s.get('job');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}})}
const save=()=>db(true,job).catch(()=>say('Could not save on this phone; export your files.'));
async function show(j){job=j;img=await createImageBitmap(j.blob);cv.width=cv.clientWidth*devicePixelRatio;cv.height=cv.clientHeight*devicePixelRatio;
  const k=Math.min(cv.width/img.width,cv.height/img.height);view={k,x:(cv.width-img.width*k)/2,y:(cv.height-img.height*k)/2};draw()}
function draw(){
  if(!img)return;cx.setTransform(1,0,0,1,0,0);cx.clearRect(0,0,cv.width,cv.height);
  cx.setTransform(view.k,0,0,view.k,view.x,view.y);cx.drawImage(img,0,0);
  const u=devicePixelRatio/view.k,path=(a,col,close)=>{cx.beginPath();a.forEach((p,i)=>cx[i?'lineTo':'moveTo'](p.x,p.y));if(close)cx.closePath();cx.strokeStyle=col;cx.lineWidth=2*u;cx.stroke();a.forEach(p=>dot(p,col))};
  const dot=(p,col)=>{cx.beginPath();cx.arc(p.x,p.y,5*u,0,7);cx.fillStyle=col;cx.fill()};
  path(job.boundary,'#ffd400',true);path(job.line,'#00e5ff');
  job.points.forEach((p,i)=>{dot(p,'#ff3b30');cx.font=`bold ${15*u}px sans-serif`;cx.fillStyle='#fff';cx.fillText(i+1,p.x+7*u,p.y)});
  if(here)dot(here,'#2979ff');
  const b=job.boundary.map(world);let t=`${job.count} photos, ${job.unmatched} placed by GPS only.`;
  if(b.length>2){const a=polyArea(b),per=b.reduce((s,p,i)=>{const q=b[(i+1)%b.length];return s+Math.hypot(q.x-p.x,q.y-p.y)},0);
    t+=` Area ${(a/4046.856).toFixed(3)} acres (${(a/40.4686).toFixed(1)} cents, ${(a/1e4).toFixed(3)} ha). Perimeter ${per.toFixed(1)} m.`}
  const l=job.line.map(world);if(l.length>1)t+=` Distance ${l.slice(1).reduce((s,p,i)=>s+Math.hypot(p.x-l[i].x,p.y-l[i].y),0).toFixed(1)} m.`;
  $('info').textContent=t;
  $('points').replaceChildren(...job.points.map(p=>Object.assign(document.createElement('li'),{textContent:`${p.name}: ${ll(p)}`})));
}
const ptr=new Map();let moved=0;
const local=e=>{const r=cv.getBoundingClientRect();return{x:(e.clientX-r.left)*devicePixelRatio,y:(e.clientY-r.top)*devicePixelRatio}};
cv.onpointerdown=e=>{cv.setPointerCapture(e.pointerId);if(!ptr.size)moved=0;ptr.set(e.pointerId,local(e))};
cv.onpointermove=e=>{const old=ptr.get(e.pointerId);if(!old)return;const n=local(e);moved+=Math.hypot(n.x-old.x,n.y-old.y);
  if(ptr.size===1){view.x+=n.x-old.x;view.y+=n.y-old.y}
  else{const o=[...ptr].find(([i])=>i!==e.pointerId)[1],f=Math.hypot(n.x-o.x,n.y-o.y)/(Math.hypot(old.x-o.x,old.y-o.y)||1),m={x:(n.x+o.x)/2,y:(n.y+o.y)/2};view.k*=f;view.x=m.x-(m.x-view.x)*f;view.y=m.y-(m.y-view.y)*f;moved=99}
  ptr.set(e.pointerId,n);draw()};
cv.onpointercancel=e=>ptr.delete(e.pointerId);
cv.onpointerup=e=>{ptr.delete(e.pointerId);if(!job||ptr.size||moved>12||mode==='pan')return;const s=local(e),p={x:(s.x-view.x)/view.k,y:(s.y-view.y)/view.k};
  if(mode==='bound')job.boundary.push(p);else if(mode==='dist')job.line.push(p);else{const name=prompt('Point name',`Point ${job.points.length+1}`);if(!name)return;job.points.push({...p,name})}
  draw();save()};
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('on',x===b))});
$('undo').onclick=()=>{if(!job)return;({bound:job.boundary,dist:job.line,point:job.points})[mode]?.pop();draw();save()};
$('files').onchange=e=>say(`${e.target.files.length} photos selected.`);
$('go').onclick=async()=>{try{$('go').disabled=true;const j=await stitch([...$('files').files],+$('alt').value||60,say);await show(j);say('Map ready. Tap Boundary and mark the field corners.');save()}catch(e){say(e.message)}finally{$('go').disabled=false}};
$('open').onclick=async()=>{const j=await db();j?show(j):say('No saved map yet.')};
$('me').onclick=()=>job&&navigator.geolocation.getCurrentPosition(g=>{const q=toXY(job.o,g.coords.latitude,g.coords.longitude);here={x:(q.x-job.x0)/job.mpp,y:(q.y-job.y0)/job.mpp};draw();say(`You are the blue dot, accuracy about ${Math.round(g.coords.accuracy)} m.`)},e=>say(e.message),{enableHighAccuracy:true});
function give(name,data,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
const esc=s=>s.replace(/[<&>]/g,c=>`&#${c.charCodeAt(0)};`);
$('png').onclick=()=>job&&give('field.png',job.blob,'image/png');
$('pgw').onclick=()=>{if(!job)return;const o=toLL(job.o,job.x0+job.mpp/2,job.y0+job.mpp/2);give('field.pgw',[job.mpp/kx(job.o.lat),0,0,-job.mpp/KY,o.lon,o.lat].join('\n'),'text/plain')};
$('kml').onclick=()=>{if(!job)return;const c=p=>{const g=geo(p);return `${g.lon},${g.lat},0`},b=job.boundary;
  const poly=b.length>2?`<Placemark><name>Boundary</name><Polygon><outerBoundaryIs><LinearRing><coordinates>${[...b,b[0]].map(c).join(' ')}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>`:'';
  give('field.kml',`<?xml version="1.0"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${poly}${job.points.map(p=>`<Placemark><name>${esc(p.name)}</name><Point><coordinates>${c(p)}</coordinates></Point></Placemark>`).join('')}</Document></kml>`,'application/vnd.google-earth.kml+xml')};
$('csv').onclick=()=>job&&give('points.csv',['type,name,lat,lon',...job.points.map(p=>`point,"${p.name.replace(/"/g,'""')}",${ll(p).replace(' ','')}`),...job.boundary.map((p,i)=>`corner,${i+1},${ll(p).replace(' ','')}`)].join('\n'),'text/csv');
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
