/* หาขอบคนในรูป ทำในเครื่องทั้งหมด · people = Robust Video Matting (แยกเฉพาะคน) · object = U2-Netp (ของที่คนถือ เช่น ช่อดอกไม้) */
importScripts('ort.wasm.min.js');
let A,B;
onmessage=async({data:q})=>{
  try{
    if(q.init){
      ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':URL.createObjectURL(new Blob([q.wasm],{type:'application/wasm'}))};
      const o={executionProviders:['wasm'],graphOptimizationLevel:'all',logSeverityLevel:3};A=await ort.InferenceSession.create(q.people,o);B=await ort.InferenceSession.create(q.object,o);postMessage({ready:1});return;
    }
    const bm=q.bm,w=bm.width,h=bm.height,px=(W,H)=>{const c=new OffscreenCanvas(W,H),x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bm,0,0,W,H);return x.getImageData(0,0,W,H).data};
    const nchw=(d,n,m,s)=>{const f=new Float32Array(n*3);for(let i=0;i<n;i++)for(let c=0;c<3;c++)f[i+c*n]=(d[i*4+c]/255-m[c])/s[c];return f};
    /* คน: รอบสองใช้ความจำจากรอบแรก ขอบนิ่งขึ้น */
    const src=new ort.Tensor('float32',nchw(px(w,h),w*h,[0,0,0],[1,1,1]),[1,3,h,w]),ds=new ort.Tensor('float32',[Math.min(1,480/Math.max(w,h))],[1]);
    let r=[1,2,3,4].map(()=>new ort.Tensor('float32',[0],[1,1,1,1])),o;for(let n=0;n<2;n++){o=await A.run({src,r1i:r[0],r2i:r[1],r3i:r[2],r4i:r[3],downsample_ratio:ds});r=[o.r1o,o.r2o,o.r3o,o.r4o]}
    const p=o.pha.data,m=new Uint8Array(w*h);for(let i=0;i<m.length;i++)m[i]=p[i]*255+.5;
    /* ของที่ถือ: เอาเฉพาะส่วนที่อยู่ในกรอบตัวคน ของที่ตั้งอยู่ข้างหลังไม่นับ */
    const t=await B.run({[B.inputNames[0]]:new ort.Tensor('float32',nchw(px(320,320),102400,[.485,.456,.406],[.229,.224,.225]),[1,3,320,320])}),u=t[B.outputNames[0]].data;let lo=1,hi=0;for(const v of u){if(v<lo)lo=v;if(v>hi)hi=v}
    bm.close();const L=label(m,w,h,i=>m[i]>127),min=w*h*.004,cv=new OffscreenCanvas(w,h),x=cv.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';
    for(const g of L.list){if(g.n<min){for(let i=0;i<m.length;i++)if(L.id[i]===g.id)m[i]=0;continue}const H=hull(L.id,g.id,w,h);if(H.length>2){x.beginPath();H.forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.fill()}}
    const H=x.getImageData(0,0,w,h).data;let area=0;
    if(hi-lo>.2)for(let y=0,i=0;y<h;y++)for(let X=0;X<w;X++,i++)if(H[i*4]>127&&m[i]<250){const v=((u[(y*320/h|0)*320+(X*320/w|0)]-lo)/(hi-lo)-.35)*3;if(v>0)m[i]=Math.max(m[i],Math.min(255,v*255))}
    const Z=label(m,w,h,i=>m[i]<128);for(const g of Z.list)if(!g.edge&&g.n<w*h*.03)for(let i=0;i<m.length;i++)if(Z.id[i]===g.id)m[i]=255;       // รูเล็กในตัวคน
    for(const v of m)if(v>127)area++;
    const W=w>>1,h2=h>>1,s=new Uint8Array(W*h2);for(let y=0,i=0;y<h2;y++)for(let X=0;X<W;X++,i++){const j=y*2*w+X*2;s[i]=(m[j]+m[j+1]+m[j+w]+m[j+w+1]+2)>>2}      // ย่อครึ่งหนึ่งก่อนเก็บ เปิดโฟลเดอร์ใหญ่ไม่กินแรม
    postMessage({id:q.id,m:{w:W,h:h2,d:s,none:area<w*h*.01}},[s.buffer]);
  }catch(e){postMessage({id:q.id,err:e?.message||String(e)})}
};
function label(m,w,h,on){
  const id=new Int32Array(w*h),st=new Int32Array(w*h),list=[];let k=0;
  for(let s=0;s<id.length;s++){if(id[s]||!on(s))continue;k++;let n=0,sp=0,edge=false;st[sp++]=s;id[s]=k;
    while(sp){const i=st[--sp],x=i%w,y=i/w|0;n++;if(!x||!y||x===w-1||y===h-1)edge=true;
      if(x&&!id[i-1]&&on(i-1)){id[i-1]=k;st[sp++]=i-1}if(x<w-1&&!id[i+1]&&on(i+1)){id[i+1]=k;st[sp++]=i+1}if(y&&!id[i-w]&&on(i-w)){id[i-w]=k;st[sp++]=i-w}if(y<h-1&&!id[i+w]&&on(i+w)){id[i+w]=k;st[sp++]=i+w}}
    list.push({id:k,n,edge})}
  return{id,list};
}
function hull(id,k,w,h){
  const P=[];for(let y=0;y<h;y++){let a=-1,b=-1;for(let x=0;x<w;x++)if(id[y*w+x]===k){if(a<0)a=x;b=x}if(a>=0){P.push([a,y]);if(b>a)P.push([b,y])}}
  P.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const X=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),half=Q=>{const s=[];for(const p of Q){while(s.length>1&&X(s[s.length-2],s[s.length-1],p)<=0)s.pop();s.push(p)}s.pop();return s};
  return[...half(P),...half(P.reverse())];
}
