// GPS placement -> patch matching -> global similarity adjustment -> mosaic
const WW=640;
async function loadWork(file){
  const url=URL.createObjectURL(file),im=new Image();im.src=url;await im.decode();
  const c=document.createElement('canvas');c.width=WW;c.height=Math.round(WW*im.height/im.width);
  const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(url);
  const px=g.getImageData(0,0,c.width,c.height).data,gray=new Uint8Array(c.width*c.height);
  for(let i=0;i<gray.length;i++)gray[i]=(px[4*i]*3+px[4*i+1]*6+px[4*i+2])/10;
  const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));c.width=c.height=1;
  return {gray,blob,w:WW,h:Math.round(WW*im.height/im.width)};
}
const toWorld=(p,u,v)=>({x:p.a*(u-p.w/2)-p.b*(v-p.h/2)+p.tx,y:p.b*(u-p.w/2)+p.a*(v-p.h/2)+p.ty});
function toPix(p,x,y){const k=p.a*p.a+p.b*p.b,X=x-p.tx,Y=y-p.ty;return{u:(p.a*X+p.b*Y)/k+p.w/2,v:(p.a*Y-p.b*X)/k+p.h/2}}
// resample one photo onto a north-up grid
function grid(p,x0,y0,r,W,H){
  const o=new Float32Array(W*H).fill(-1);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){const q=toPix(p,x0+i*r,y0+j*r),u=q.u|0,v=q.v|0;if(u>=0&&v>=0&&u<p.w&&v<p.h)o[j*W+i]=p.gray[v*p.w+u]}
  return o;
}
function ncc(A,B,W,ax,ay,bx,by){
  let n=0,sa=0,sb=0,aa=0,bb=0,ab=0;
  for(let j=-8;j<=8;j+=2)for(let i=-8;i<=8;i+=2){const a=A[(ay+j)*W+ax+i],b=B[(by+j)*W+bx+i];if(a<0||b<0)return -1;n++;sa+=a;sb+=b;aa+=a*a;bb+=b*b;ab+=a*b}
  const va=aa-sa*sa/n,vb=bb-sb*sb/n;return va<n*20||vb<n*20?-1:(ab-sa*sb/n)/Math.sqrt(va*vb);
}
function matchPair(P,Q,r){
  const box=p=>[[0,0],[p.w,0],[0,p.h],[p.w,p.h]].map(c=>toWorld(p,...c));
  const lim=(f,k)=>f(...box(P).map(c=>c[k])),lim2=(f,k)=>f(...box(Q).map(c=>c[k]));
  const x0=Math.max(lim(Math.min,'x'),lim2(Math.min,'x')),x1=Math.min(lim(Math.max,'x'),lim2(Math.max,'x'));
  const y0=Math.max(lim(Math.min,'y'),lim2(Math.min,'y')),y1=Math.min(lim(Math.max,'y'),lim2(Math.max,'y'));
  const W=Math.floor((x1-x0)/r),H=Math.floor((y1-y0)/r);if(W<60||H<60)return[];
  const A=grid(P,x0,y0,r,W,H),B=grid(Q,x0,y0,r,W,H),R=Math.min(48,Math.max(16,Math.round(8/r))),found=[];
  for(let cy=0;cy<5;cy++)for(let cx=0;cx<6;cx++){
    let best=0,ax=0,ay=0;
    for(let y=Math.max(9,cy*H/5|0);y<Math.min(H-9,(cy+1)*H/5);y+=3)for(let x=Math.max(9,cx*W/6|0);x<Math.min(W-9,(cx+1)*W/6);x+=3){
      const c=A[y*W+x],g=Math.abs(A[y*W+x+2]-c)+Math.abs(A[(y+2)*W+x]-c);if(c>=0&&g>best){best=g;ax=x;ay=y}}
    if(!best)continue;
    let s=.6,bx=-1,by=-1;
    const scan=(mx,my,R,step)=>{for(let y=Math.max(9,my-R);y<=Math.min(H-10,my+R);y+=step)for(let x=Math.max(9,mx-R);x<=Math.min(W-10,mx+R);x+=step){const v=ncc(A,B,W,ax,ay,x,y);if(v>s){s=v;bx=x;by=y}}};
    scan(ax,ay,R,2);if(bx<0)continue;scan(bx,by,1,1);
    const pa={x:x0+ax*r,y:y0+ay*r},pb={x:x0+bx*r,y:y0+by*r};
    found.push({a:toPix(P,pa.x,pa.y),b:toPix(Q,pb.x,pb.y),dx:pb.x-pa.x,dy:pb.y-pa.y});
  }
  let keep=[];for(const c of found){const k=found.filter(d=>Math.hypot(c.dx-d.dx,c.dy-d.dy)<4*r);if(k.length>keep.length)keep=k}
  return keep.length>=5?keep:[];
}
function fit(S,T){
  let n=0,sx=0,sy=0,X=0,Y=0;S.forEach((s,i)=>{const w=s.wt;n+=w;sx+=w*s.x;sy+=w*s.y;X+=w*T[i].x;Y+=w*T[i].y});sx/=n;sy/=n;X/=n;Y/=n;
  let a=0,b=0,d=0;S.forEach((s,i)=>{const w=s.wt,x=s.x-sx,y=s.y-sy,u=T[i].x-X,v=T[i].y-Y;a+=w*(x*u+y*v);b+=w*(x*v-y*u);d+=w*(x*x+y*y)});
  a/=d;b/=d;return{a,b,tx:X-a*sx+b*sy,ty:Y-b*sx-a*sy};
}
async function stitch(files,defAlt,say){
  const list=[];
  for(const f of files){const m=await readMeta(f);if(m.lat)list.push({...m,file:f})}
  if(list.length<2)throw Error('Fewer than 2 photos have GPS. Pick them through the Files app.');
  list.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const o={lat:list[0].lat,lon:list[0].lon},pos=list.map(m=>toXY(o,m.lat,m.lon));
  const P=[];
  for(let i=0;i<list.length;i++){
    say(`Reading photo ${i+1} of ${list.length}`);
    const m=list[i],w=await loadWork(m.file),a=pos[Math.max(0,i-1)],b=pos[Math.min(list.length-1,i+1)];
    const yaw=(m.yaw??Math.atan2(b.x-a.x,a.y-b.y)*180/Math.PI)*Math.PI/180;
    const alt=m.alt>5?m.alt:defAlt,diag=alt*43.27/(m.f35||24),s=diag/Math.hypot(w.w,w.h);
    const p={...w,a:s*Math.cos(yaw),b:s*Math.sin(yaw),tx:pos[i].x,ty:pos[i].y,s,diag,links:[]};
    p.prior=[[0,0],[w.w,0],[0,w.h],[w.w,w.h]].map(([u,v])=>({src:{x:u-w.w/2,y:v-w.h/2,wt:.5},dst:toWorld(p,u,v)}));
    P.push(p);
  }
  const r=P.map(p=>p.s).sort((a,b)=>a-b)[P.length>>1];
  for(let i=0;i<P.length;i++){
    say(`Matching overlaps ${i+1} of ${P.length}`);await new Promise(t=>setTimeout(t));
    const near=P.map((q,j)=>[j,Math.hypot(q.tx-P[i].tx,q.ty-P[i].ty)]).filter(([j,d])=>j>i&&d<.75*P[i].diag).sort((a,b)=>a[1]-b[1]).slice(0,6);
    for(const [j] of near)for(const m of matchPair(P[i],P[j],r)){P[i].links.push({me:m.a,j,it:m.b});P[j].links.push({me:m.b,j:i,it:m.a})}
  }
  say('Aligning all photos');
  for(let n=0;n<60;n++)for(const p of P){
    const S=p.prior.map(q=>q.src),T=p.prior.map(q=>q.dst);
    for(const l of p.links){S.push({x:l.me.u-p.w/2,y:l.me.v-p.h/2,wt:1});T.push(toWorld(P[l.j],l.it.u,l.it.v))}
    Object.assign(p,fit(S,T));
  }
  const C=P.flatMap(p=>[[0,0],[p.w,0],[p.w,p.h],[0,p.h]].map(c=>toWorld(p,...c)));
  const x0=Math.min(...C.map(c=>c.x)),y0=Math.min(...C.map(c=>c.y)),bw=Math.max(...C.map(c=>c.x))-x0,bh=Math.max(...C.map(c=>c.y))-y0;
  const mpp=Math.max(r,bw/4000,bh/4000),c=document.createElement('canvas');c.width=Math.ceil(bw/mpp);c.height=Math.ceil(bh/mpp);
  const g=c.getContext('2d'),t=document.createElement('canvas'),tg=t.getContext('2d');
  for(const soft of [false,true])for(let i=0;i<P.length;i++){
    say(`Building map ${i+1} of ${P.length}`);const p=P[i],im=await createImageBitmap(p.blob);
    t.width=p.w;t.height=p.h;tg.drawImage(im,0,0);im.close();
    if(soft){tg.globalCompositeOperation='destination-in';for(const [x,y] of [[p.w,0],[0,p.h]]){const q=tg.createLinearGradient(0,0,x,y);[[0,0],[.25,1],[.75,1],[1,0]].forEach(([s,a])=>q.addColorStop(s,`rgba(0,0,0,${a})`));tg.fillStyle=q;tg.fillRect(0,0,p.w,p.h)}}
    const z=toWorld(p,0,0);g.setTransform(p.a/mpp,p.b/mpp,-p.b/mpp,p.a/mpp,(z.x-x0)/mpp,(z.y-y0)/mpp);g.drawImage(t,0,0);
  }
  const blob=await new Promise(res=>c.toBlob(res,'image/png'));
  return {blob,o,x0,y0,mpp,count:P.length,unmatched:P.filter(p=>!p.links.length).length,boundary:[],points:[],line:[]};
}
