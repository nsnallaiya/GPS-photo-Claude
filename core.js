// EXIF + DJI XMP reader and local geo maths
async function readMeta(file){
  const buf=await file.slice(0,262144).arrayBuffer(),d=new DataView(buf),m={name:file.name};
  if(d.getUint16(0)!==0xFFD8)return m;
  const text=new TextDecoder('latin1').decode(buf);
  const x=k=>{const r=text.match(new RegExp('drone-dji:'+k+'(?:="|>)\\s*([+-]?[\\d.]+)'));return r?+r[1]:undefined};
  m.alt=x('RelativeAltitude');m.yaw=x('GimbalYawDegree')??x('FlightYawDegree');
  for(let p=2;p+4<d.byteLength;){
    const mark=d.getUint16(p),len=d.getUint16(p+2);
    if(mark===0xFFE1&&d.getUint32(p+4)===0x45786966){tiff(d,p+10,m);break}
    if(mark===0xFFDA)break;p+=2+len;
  }
  return m;
}
function tiff(d,base,m){
  const le=d.getUint16(base)===0x4949,u16=o=>d.getUint16(o,le),u32=o=>d.getUint32(o,le);
  const ifd=off=>{const t={},s=base+off;for(let i=0,n=u16(s);i<n;i++){const e=s+2+i*12,type=u16(e+2),c=u32(e+4),size=({2:1,3:2,4:4,5:8}[type]||1)*c;t[u16(e)]={type,c,o:size>4?base+u32(e+8):e+8}}return t};
  const rat=(t,i=0)=>u32(t.o+i*8)/u32(t.o+i*8+4);
  const main=ifd(u32(base+4));
  if(main[0x8769]){const ex=ifd(u32(main[0x8769].o));if(ex[0xA405])m.f35=u16(ex[0xA405].o)}
  if(main[0x8825]){
    const g=ifd(u32(main[0x8825].o));if(!g[2]||!g[4])return;
    const dms=t=>rat(t,0)+rat(t,1)/60+rat(t,2)/3600,ch=t=>t?String.fromCharCode(d.getUint8(t.o)):'';
    m.lat=dms(g[2])*(ch(g[1])==='S'?-1:1);m.lon=dms(g[4])*(ch(g[3])==='W'?-1:1);
  }
}
const KY=110574,kx=lat=>111320*Math.cos(lat*Math.PI/180);
const toXY=(o,lat,lon)=>({x:(lon-o.lon)*kx(o.lat),y:-(lat-o.lat)*KY});
const toLL=(o,x,y)=>({lat:o.lat-y/KY,lon:o.lon+x/kx(o.lat)});
function polyArea(p){let a=0;p.forEach((q,i)=>{const r=p[(i+1)%p.length];a+=q.x*r.y-r.x*q.y});return Math.abs(a)/2}
