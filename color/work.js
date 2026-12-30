importScripts('color.js?v=43');
importScripts('../rim/rim.js?v=3');
/* แต่งไฟล์เต็มทีละรูปนอกหน้าจอ หน้าเว็บจึงไม่ค้าง */
let P=null;
onmessage=async({data:q})=>{
  if('lut' in q){P=q.lut;return}
  if(q.geo){try{const c=new OffscreenCanvas(q.w,q.h);c.getContext('2d',{willReadFrequently:true}).putImageData(new ImageData(q.geo,q.w,q.h),0,0);const g=rimGeo(c,q.m,q.y,q.small);postMessage({id:q.id,g},g?[...new Set(Object.values(g).flat().filter(v=>ArrayBuffer.isView(v)).map(v=>v.buffer))]:[])}catch(e){postMessage({id:q.id,err:e.message})}return}
  try{
    const bm=await createImageBitmap(q.file),c=new OffscreenCanvas(bm.width,bm.height),x=c.getContext('2d',{willReadFrequently:true});x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(bm,0,0);
    const J={A:q.auto?autoTab(bm):null,B:basicLut(q.b),P,k:q.k,t:q.t,S:q.s||null};bm.close();const Z=q.r&&q.m?rimGeo(c,q.m,q.r.y):null,R=Z?rimMap(Z,q.r):null;if(J.S)J.M=softMaps(softSmall(c),J);       // แผนที่แสงฟุ้งมาจากทั้งเฟรม ทำครั้งเดียวก่อนแบ่งแถบ
    for(let y=0;y<c.height;y+=512){const h=Math.min(512,c.height-y),im=x.getImageData(0,y,c.width,h);develop(im.data,c.width,c.height,y,J);if(Z)sunApply(im.data,c.width,c.height,y,Z,q.r.v,q.r.s);rimApply(im.data,c.width,c.height,y,R);x.putImageData(im,0,y)}
    postMessage({id:q.id,blob:await c.convertToBlob({type:'image/jpeg',quality:.95})});
  }catch(e){postMessage({id:q.id,err:e.message})}
};
