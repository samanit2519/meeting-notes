/* ส่วนที่ทั้งสองหน้าใช้ร่วมกัน: คุยกับโปรแกรมใน Google และดึงภาพย่อ */
const VERSION='2',$=id=>document.getElementById(id),Q=new URLSearchParams(location.search);
const store={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const SHOP='AKfycbwbq7YG8CU8g7AIq1u7kSQIsTd4xg_9NvNgvE0rRESB2cZsdaz_fa2FYRsghdn6QAVR';   // โปรแกรมของร้านใน Google (ลิงก์ /exec) ใช้ได้ทุกเครื่อง
let G=SHOP;
class NetError extends Error{}
async function call(f,...a){
  const again=!['createJob','setupPin','login'].includes(f);   // คำสั่งอื่นส่งซ้ำได้ ไม่เกิดผลซ้ำ
  for(let n=0;;n++){
    try{
      const r=await fetch(`https://script.google.com/macros/s/${G}/exec`,{method:'POST',credentials:'omit',body:JSON.stringify({f,a})});
      const t=await r.text();let j;try{j=JSON.parse(t)}catch{throw new NetError('โปรแกรมใน Google ไม่ตอบ ลองใหม่อีกครั้ง')}
      if('err' in j)throw new Error(j.err);
      return j.ok;
    }catch(e){
      const net=e instanceof NetError||e instanceof TypeError;
      if(net&&again&&n<2){await wait(1200*(n+1));continue}
      throw e instanceof TypeError?new NetError('ต่ออินเทอร์เน็ตไม่ได้ ตรวจสัญญาณแล้วลองใหม่'):e;
    }
  }
}
/* โหลดภาพย่อเฉพาะรูปที่เลื่อนมาถึง ทีละชุด */
class Thumbs{
  constructor(load){this.load=load;this.data=new Map;this.q=new Map;this.run=0;this.tries=new Map;
    this.io=new IntersectionObserver(es=>{for(const e of es){const id=e.target.dataset.id;if(e.isIntersecting)this.need(id);else if(this.q.has(id))this.q.delete(id)}this.kick()},{rootMargin:'700px 0px'})}
  watch(img){const d=this.data.get(img.dataset.id);if(d)img.src=d;else this.io.observe(img)}
  need(id){if(!this.data.has(id)&&(this.tries.get(id)||0)<4)this.q.set(id,1)}
  kick(){clearTimeout(this.t);this.t=setTimeout(()=>this.pump(),60)}
  pump(){while(this.run<4&&this.q.size){const ids=[...this.q.keys()].slice(0,12);ids.forEach(i=>this.q.delete(i));this.run++;this.batch(ids).finally(()=>{this.run--;this.pump()})}}
  async batch(ids){
    let res=[];try{res=await this.load(ids)}catch{}
    const got=new Map(res.filter(x=>x.data).map(x=>[x.id,x.data]));
    for(const id of ids){
      const els=document.querySelectorAll(`img[data-id="${id}"]`);
      if(got.has(id)){this.data.set(id,got.get(id));els.forEach(i=>{i.src=got.get(id);this.io.unobserve(i)})}
      else{const n=(this.tries.get(id)||0)+1;this.tries.set(id,n);if(n<4)setTimeout(()=>{if([...els].some(e=>e.isConnected)){this.need(id);this.kick()}},2500*n)}
    }
  }
}
