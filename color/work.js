importScripts('color.js?v=42');
/* แต่งไฟล์เต็มทีละรูปนอกหน้าจอ หน้าเว็บจึงไม่ค้าง */
let P=null;
onmessage=async({data:q})=>{
  if('lut' in q){P=q.lut;return}
  try{
    const bm=await createImageBitmap(q.file),c=new OffscreenCanvas(bm.width,bm.height),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bm,0,0);
    const A=q.auto?autoTab(bm):null,B=basicLut(q.b);bm.close();
    for(let y=0;y<c.height;y+=512){const h=Math.min(512,c.height-y),im=x.getImageData(0,y,c.width,h),d=im.data;if(A||B||(P&&q.k))applyColor(d,A,q.k?P:null,q.k,B);
      if(q.t){const[R,G,B]=q.t;for(let i=0;i<d.length;i+=4){d[i]=R[d[i]];d[i+1]=G[d[i+1]];d[i+2]=B[d[i+2]]}}if(P&&q.k)applyFx(d,c.width,c.height,y,P.fx,q.k);x.putImageData(im,0,y)}
    postMessage({id:q.id,blob:await c.convertToBlob({type:'image/jpeg',quality:.95})});
  }catch(e){postMessage({id:q.id,err:e.message})}
};
