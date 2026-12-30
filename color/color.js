/* ---------- แต่งสี ใช้ร่วมกันทุกเมนู: ออโต้ทีละรูปก่อน แล้วใส่พรีเซต 1 ตัวทับ (พรีเซตแปลงเป็นตารางสี 3 มิติ) ---------- */
const cl=x=>x<0?0:x>1?1:x,ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)},lum=(r,g,b)=>.2126*r+.7152*g+.0722*b;
function parseCube(t){
  const n=+(/^\s*LUT_3D_SIZE\s+(\d+)/mi.exec(t)||[])[1];if(!n)throw Error(/LUT_1D_SIZE/i.test(t)?'เป็น LUT แบบ 1D ใช้ไม่ได้ ต้องเป็นแบบ 3D':'ไม่ใช่ไฟล์ .cube ที่ใช้ได้');if(n<2||n>65)throw Error('ตาราง LUT ใหญ่เกินไป เลือกไม่เกิน 64');
  const dom=k=>(new RegExp('^\\s*'+k+'\\s+(.+)$','mi').exec(t)||[])[1]?.trim().split(/\s+/).map(Number);
  if((dom('DOMAIN_MIN')||[0]).some(x=>x!==0)||(dom('DOMAIN_MAX')||[1]).some(x=>x!==1))throw Error('LUT นี้ทำมาสำหรับ LOG หรือ HDR ใช้กับรูป JPEG ไม่ได้');
  const d=new Float32Array(n*n*n*3);let i=0;for(const l of t.split('\n')){const m=/^\s*(-?[\d.][\d.eE+-]*)\s+(-?[\d.][\d.eE+-]*)\s+(-?[\d.][\d.eE+-]*)\s*$/.exec(l);if(m&&i<d.length){d[i++]=cl(+m[1]);d[i++]=cl(+m[2]);d[i++]=cl(+m[3])}}
  if(i!==d.length)throw Error('ไฟล์ .cube ไม่ครบ');return{n,d,note:''};
}
function curve(pts){   // เส้นโค้งเรียบที่ไม่ย้อนกลับ
  if(!pts||pts.length<2||pts.every(([x,y])=>Math.abs(x-y)<.002))return null;const n=pts.length,h=[],m=[],t=[];
  for(let i=0;i<n-1;i++){h[i]=Math.max(1e-4,pts[i+1][0]-pts[i][0]);m[i]=(pts[i+1][1]-pts[i][1])/h[i]}t[0]=m[0];t[n-1]=m[n-2];for(let i=1;i<n-1;i++)t[i]=m[i-1]*m[i]<=0?0:2*m[i-1]*m[i]/(m[i-1]+m[i]);
  return x=>{if(x<=pts[0][0])return pts[0][1];if(x>=pts[n-1][0])return pts[n-1][1];let i=0;while(x>pts[i+1][0])i++;const u=(x-pts[i][0])/h[i],a=u*u,b=a*u;return cl((2*b-3*a+1)*pts[i][1]+(b-2*a+u)*h[i]*t[i]+(3*a-2*b)*pts[i+1][1]+(b-a)*h[i]*t[i+1])};
}
function parseXmp(t,ext){     // ext = เมนูแต่งรูป: ส่งค่า Glow/Clarity/Dehaze ในไฟล์ออกไปด้วย (x) เมนูอื่นได้ผลเหมือนเดิม
  const D=new DOMParser().parseFromString(t,'application/xml'),v={},lists={};if(D.querySelector('parsererror')||!/camera-raw-settings/.test(t))throw Error('ไม่ใช่พรีเซตของ Lightroom');
  for(const e of D.getElementsByTagName('*')){if(e.localName==='Description')for(const a of e.attributes)if(a.name.startsWith('crs:')&&!(a.localName in v))v[a.localName]=a.value;
    if(e.prefix==='crs'){const li=[...e.getElementsByTagName('rdf:li')];if(/^ToneCurvePV2012/.test(e.localName))lists[e.localName]=li.map(x=>x.textContent.split(',').map(z=>+z/255));else if(!e.children.length&&!(e.localName in v))v[e.localName]=e.textContent}}
  const g=k=>+v[k]||0,p=k=>g(k)/100,C=curve(lists.ToneCurvePV2012),CR=curve(lists.ToneCurvePV2012Red),CG=curve(lists.ToneCurvePV2012Green),CB=curve(lists.ToneCurvePV2012Blue);
  const N=['Red','Orange','Yellow','Green','Aqua','Blue','Purple','Magenta'],H=[0,30,60,120,180,240,270,300,360],ad=k=>{const a=N.map(n=>p(k+n));a.push(a[0]);return a},gray=/true/i.test(v.ConvertToGrayscale||'');
  const aH=ad('HueAdjustment'),aS=ad('SaturationAdjustment'),aL=ad(gray?'GrayMixer':'LuminanceAdjustment'),hsl=[...aH,...aS,...aL].some(Boolean);
  const temp=p('IncrementalTemperature'),tint=p('IncrementalTint'),ev=g('Exposure2012'),con=p('Contrast2012'),hi=p('Highlights2012'),sh=p('Shadows2012'),wh=p('Whites2012'),bl=p('Blacks2012'),vib=p('Vibrance'),sat=p('Saturation');
  const hue=h=>{h/=60;return[cl(Math.abs(h-3)-1),cl(2-Math.abs(h-2)),cl(2-Math.abs(h-4))]},bal=g('SplitToningBalance')/200;
  const tones=[['SplitToningShadowHue','SplitToningShadowSaturation',L=>1-ss(.1,.6,L+bal)],['SplitToningHighlightHue','SplitToningHighlightSaturation',L=>ss(.4,.9,L+bal)],['ColorGradeMidtoneHue','ColorGradeMidtoneSat',L=>1-Math.abs(L-.5)*2],['ColorGradeGlobalHue','ColorGradeGlobalSat',()=>1]].filter(x=>g(x[1])).map(([h,q,w])=>{const c=hue(g(h)),l=lum(...c);return[c.map(x=>(x-l)*p(q)*.22),w]});
  // Parametric curve และความสว่างใน Color Grading
  const sp=(k,d)=>(+v[k]||d)/100,s1=sp('ParametricShadowSplit',25),s2=sp('ParametricMidtoneSplit',50),s3=sp('ParametricHighlightSplit',75),pS=p('ParametricShadows'),pD=p('ParametricDarks'),pL=p('ParametricLights'),pH=p('ParametricHighlights');
  const end=u=>u*Math.exp(1-u),hump=(x,a,b)=>{const u=(x-(a+b)/2)/(b-a);return Math.abs(u)<1?Math.cos(u*Math.PI/2)**2:0};
  const par=pS||pD||pL||pH?x=>cl(x+pS*.35*s1*end(x/s1)+pH*.35*(1-s3)*end((1-x)/(1-s3))+pD*.22*(s2-s1)*hump(x,s1,s2)+pL*.22*(s3-s2)*hump(x,s2,s3)):null;
  const lS=p('ColorGradeShadowLum'),lM=p('ColorGradeMidtoneLum'),lH=p('ColorGradeHighlightLum'),lG=p('ColorGradeGlobalLum');
  const gr=2**(.35*temp+.08*tint),gg=2**(-.16*tint),gb=2**(-.35*temp+.08*tint),gn=lum(gr,gg,gb);
  const f=(r,q,b)=>{
    let c=[r*1,q*1,b*1].map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);const e=2**ev;c=[c[0]*gr/gn*e,c[1]*gg/gn*e,c[2]*gb/gn*e];
    if(ev>0){const w=Math.min(1,ev*2);c=c.map(x=>x>.7?x+(.7+.3*(1-Math.exp((.7-x)/.3))-x)*w:x)}
    c=c.map(x=>{x=cl(x);return x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055});
    let L=lum(...c),M=L+con*1.4*(L-.5)*L*(1-L)+hi*.2*ss(.4,.8,L)*(1-.6*ss(.9,1,L))+sh*.2*(1-ss(.2,.6,L))*ss(0,.12,L)+wh*.12*ss(.55,1,L)+bl*.12*(1-ss(0,.35,L));M=cl(M);
    if(M!==L){const k=L>.001?M/L:1;c=c.map(x=>cl(.5*x*k+.5*(x+M-L)))}
    if(par)c=c.map(par);if(C)c=c.map(C);if(CR)c[0]=CR(c[0]);if(CG)c[1]=CG(c[1]);if(CB)c[2]=CB(c[2]);
    const mx=Math.max(...c),mn=Math.min(...c),dl=mx-mn;L=lum(...c);
    if(hsl&&dl>.004){
      let h=60*(mx===c[0]?((c[1]-c[2])/dl+6)%6:mx===c[1]?(c[2]-c[0])/dl+2:(c[0]-c[1])/dl+4),i=0;while(h>H[i+1])i++;const u=(h-H[i])/(H[i+1]-H[i]),z=a=>a[i]*(1-u)+a[i+1]*u,S=ss(0,.25,dl/Math.max(mx,.001));
      const h2=(h+z(aH)*28*S+360)%360,k=Math.max(0,1+z(aS)*S),y=z(aL)*.25*S*(gray?1.4:1),q=hue(h2).map(x=>mn+dl*x),l=lum(...q);c=q.map(x=>cl(l+(x-l)*k+y+(L-l)*.6));L=lum(...c);
    }
    if(gray)c=[L,L,L];else if(vib||sat){const s0=mx?dl/mx:0,k=Math.max(0,(1+sat)*(1+vib*(1-s0)*.7));c=c.map(x=>cl(L+(x-L)*k))}
    for(const[t,w]of tones){const k=w(L);c=c.map((x,i)=>cl(x+t[i]*k))}
    if(lS||lM||lH||lG){const q=lum(...c),y=lS*.16*(1-ss(0,.6,q+bal))+lM*.14*4*q*(1-q)+lH*.16*ss(.4,1,q+bal)+lG*.14;c=c.map(x=>cl(x+y))}
    return c;
  };
  const n=33,d=new Float32Array(n*n*n*3);let i=0;for(let b=0;b<n;b++)for(let q=0;q<n;q++)for(let r=0;r<n;r++){const c=f(r/32,q/32,b/32);d[i++]=c[0];d[i++]=c[1];d[i++]=c[2]}
  const miss=[['Clarity2012','Clarity'],['Texture','Texture'],['Dehaze','Dehaze'],['LuminanceSmoothing','ลดนอยส์'],['Glow','Glow']].filter(x=>g(x[0])).map(x=>x[1]);if(g('Sharpness')>40)miss.push('เพิ่มความคม');
  if(/<crs:(MaskGroupBasedCorrections|GradientBasedCorrections|CircularGradientBasedCorrections)>/.test(t))miss.push('มาสก์');if(['RedHue','RedSaturation','GreenHue','GreenSaturation','BlueHue','BlueSaturation'].some(k=>g(k)))miss.push('Calibration');
  if(/<crs:Look>/.test(t)&&!/crs:Name="Adobe (Color|Standard|Monochrome)"/.test(t))miss.push('โปรไฟล์สี');
  let same=true;for(let j=0;same&&j<d.length;j+=3){const z=j/3,w=[z%n,(z/n|0)%n,z/n/n|0];same=w.every((x,q)=>Math.abs(d[j+q]-x/32)<.004)}
  const fx={};if(g('PostCropVignetteAmount'))Object.assign(fx,{v:p('PostCropVignetteAmount'),vm:'PostCropVignetteMidpoint' in v?p('PostCropVignetteMidpoint'):.5,vf:'PostCropVignetteFeather' in v?p('PostCropVignetteFeather'):.5,vr:p('PostCropVignetteRoundness')});
  if(g('GrainAmount')>0)Object.assign(fx,{g:p('GrainAmount'),gs:'GrainSize' in v?g('GrainSize'):25,gf:'GrainFrequency' in v?p('GrainFrequency'):.5});
  const lim=(k,a)=>Math.max(a,Math.min(100,g(k))),x=ext&&['Glow','Clarity2012','Dehaze'].some(k=>g(k))?Object.fromEntries([['ga','Glow',0],['cl','Clarity2012',-100],['dh','Dehaze',-100]].filter(q=>q[1]in v&&v[q[1]].trim()&&isFinite(v[q[1]])).map(q=>[q[0],lim(q[1],q[2])])):null;
  const nt=q=>'สีใกล้เคียง Lightroom ไม่เหมือนเป๊ะ'+(q.length?' · ส่วนที่ทำตามไม่ได้: '+q.join(', '):'');
  const has=!!(fx.v||fx.g);if(same&&!has&&!x)throw Error(miss.length?'พรีเซตนี้มีแต่ส่วนที่โปรแกรมทำไม่ได้: '+miss.join(', '):'พรีเซตนี้ไม่มีการปรับแสงหรือสี');
  return{n,d,fx:has?fx:null,note:nt(miss),...(x&&{x,nx:nt(miss.filter(q=>!/^(Clarity|Dehaze|Glow)$/.test(q)))})};
}
/* ออโต้: ขอบมืดสว่าง แสงกลาง และสมดุลสีขาว จำกัดไม่ให้ดึงแรง */
function autoTab(bm){
  const k=Math.min(1,320/Math.max(bm.width,bm.height)),c=new OffscreenCanvas(Math.max(1,bm.width*k|0),Math.max(1,bm.height*k|0)),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bm,0,0,c.width,c.height);
  const a=x.getImageData(0,0,c.width,c.height).data,h=new Float64Array(256),W=c.width,Hh=c.height;let tot=0,nr=0,ng=0,nb=0,nn=0;
  for(let i=0,j=0;i<a.length;i+=4,j++){const r=a[i],g=a[i+1],b=a[i+2],l=lum(r,g,b),dx=(j%W)/W-.5,dy=(j/W|0)/Hh-.5,w=1.6-1.8*(dx*dx+dy*dy)*2;   // กลางภาพสำคัญกว่าขอบ
    h[l|0]+=Math.max(.2,w);tot+=Math.max(.2,w);const m=Math.max(r,g,b);if(l>60&&l<240&&m-Math.min(r,g,b)<m*.22){nr+=r;ng+=g;nb+=b;nn++}}
  const q=p=>{let s=0;for(let i=0;i<256;i++){s+=h[i];if(s>=tot*p)return i/255}return 1},lo=Math.min(.09,q(.004)*.85),up=Math.max(.72,q(.995)),med=cl((q(.5)-lo)/(up-lo));
  const g=Math.min(1.12,Math.max(.68,1+(Math.log(.47)/Math.log(Math.min(.97,Math.max(.03,med)))-1)*.65)),wb=[1,1,1];
  if(nn>a.length/4*.04){const m=(nr+ng+nb)/3;[nr,ng,nb].forEach((v,i)=>wb[i]=Math.min(1.09,Math.max(.92,1+(m/v-1)*.6)))}
  return wb.map(w=>Float32Array.from({length:256},(_,i)=>cl((i/255*w-lo)/(up-lo))**g));
}
/* ปรับแสงพื้นฐานเอง: e=แสง (สตอป) c=คอนทราสต์ h=ไฮไลต์ s=ชาโดว์ t=โทนสี (-100 ถึง 100) แปลงเป็นตารางสีแบบเดียวกับพรีเซต */
const BK=['e','c','h','s','t'],_bl=new Map();
/* เพิ่มเมื่อเปิด Soft Dreamy (o.d): wh=Whites bl=Blacks ti=Tint vb=Vibrance sa=Saturation cs/cm/ch=Tone Curve ส่วนมืด กลาง สว่าง ใช้สูตรเดียวกับตัวอ่าน .xmp */
const XK=['wh','bl','ti','vb','sa','cs','cm','ch'];
const hasBasic=o=>!!o&&(BK.some(k=>+o[k])||!!o.d&&XK.some(k=>+o[k])),basicOf=o=>hasBasic(o)?Object.fromEntries([...BK,...(o.d?['d',...XK]:[])].map(k=>[k,+o[k]||0])):null;
const softCurve=o=>{const c=(v,a,b)=>Math.max(a,Math.min(b,v));return curve([[0,0],[64,c(64+(+o.cs||0),0,100)],[128,c(128+(+o.cm||0),101,155)],[192,c(192+(+o.ch||0),156,254)],[255,255]].map(q=>q.map(v=>v/255)))};
function basicLut(o){
  if(!hasBasic(o))return null;const X=o.d?o:{},key=[...BK.map(k=>+o[k]||0),...XK.map(k=>+X[k]||0)].join();let l=_bl.get(key);if(l)return l;
  const ev=+o.e||0,con=(+o.c||0)/100,hi=(+o.h||0)/100,sh=(+o.s||0)/100,t=(+o.t||0)/100,e=2**ev;
  const[wh,bl,ti,vib,sat]=['wh','bl','ti','vb','sa'].map(k=>(+X[k]||0)/100),C=softCurve(X),gr=2**(.35*t+.08*ti),gg=2**(-.16*ti),gb=2**(-.35*t+.08*ti),gn=lum(gr,gg,gb);
  const n=33,d=new Float32Array(n*n*n*3),lin=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4;let i=0;
  for(let b=0;b<n;b++)for(let g=0;g<n;g++)for(let r=0;r<n;r++){
    let c=[lin(r/32)*gr/gn*e,lin(g/32)*gg/gn*e,lin(b/32)*gb/gn*e];
    if(ev>0){const w=Math.min(1,ev*2);c=c.map(x=>x>.7?x+(.7+.3*(1-Math.exp((.7-x)/.3))-x)*w:x)}          // เพิ่มแสงแล้วส่วนสว่างไม่ขาวโพลนทันที
    c=c.map(x=>{x=cl(x);return x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055});
    const L=lum(...c),M=cl(L+con*1.4*(L-.5)*L*(1-L)+hi*.2*ss(.4,.8,L)*(1-.6*ss(.9,1,L))+sh*.2*(1-ss(.2,.6,L))*ss(0,.12,L)+wh*.12*ss(.55,1,L)+bl*.12*(1-ss(0,.35,L)));
    if(M!==L){const k=L>.001?M/L:1;c=c.map(x=>cl(.5*x*k+.5*(x+M-L)))}
    if(C)c=c.map(C);if(vib||sat){const mx=Math.max(...c),l=lum(...c),k=Math.max(0,(1+sat)*(1+vib*(1-(mx?(mx-Math.min(...c))/mx:0))*.7));c=c.map(x=>cl(l+(x-l)*k))}
    d[i++]=c[0];d[i++]=c[1];d[i++]=c[2]}
  l={n,d};if(_bl.size>40)_bl.delete(_bl.keys().next().value);_bl.set(key,l);return l;
}
const _o=[0,0,0];
function lutAt(P,r,g,b){
  const n=P.n,d=P.d,m=n-1,R=r*m,G=g*m,B=b*m,ri=R>=m?m-1:R|0,gi=G>=m?m-1:G|0,bi=B>=m?m-1:B|0,fr=R-ri,fg=G-gi,fb=B-bi,Y=n*3,Z=n*n*3;let p=(ri+(gi+bi*n)*n)*3;
  const w0=(1-fg)*(1-fb),w1=fg*(1-fb),w2=(1-fg)*fb,w3=fg*fb,e=1-fr;
  for(let c=0;c<3;c++,p++)_o[c]=w0*(d[p]*e+d[p+3]*fr)+w1*(d[p+Y]*e+d[p+Y+3]*fr)+w2*(d[p+Z]*e+d[p+Z+3]*fr)+w3*(d[p+Z+Y]*e+d[p+Z+Y+3]*fr);
}
/* a = พิกเซล RGBA · A = ตารางออโต้ · P = พรีเซต · k = ความเข้มพรีเซต 0-1 */
function applyColor(a,A,P,k,B){     // B = ปรับแสงเอง ทำหลังออโต้ ก่อนพรีเซต
  if(B){for(let i=0;i<a.length;i+=4){lutAt(B,A?A[0][a[i]]:a[i]/255,A?A[1][a[i+1]]:a[i+1]/255,A?A[2][a[i+2]]:a[i+2]/255);let r=_o[0],g=_o[1],b=_o[2];
    if(P&&k){lutAt(P,r,g,b);r+=(_o[0]-r)*k;g+=(_o[1]-g)*k;b+=(_o[2]-b)*k}a[i]=r*255+.5;a[i+1]=g*255+.5;a[i+2]=b*255+.5}return}
  const n=P?.n,d=P?.d,m=n-1;
  for(let i=0;i<a.length;i+=4){
    let r=A?A[0][a[i]]:a[i]/255,g=A?A[1][a[i+1]]:a[i+1]/255,b=A?A[2][a[i+2]]:a[i+2]/255;
    if(P){
      const R=r*m,G=g*m,B=b*m,ri=R>=m?m-1:R|0,gi=G>=m?m-1:G|0,bi=B>=m?m-1:B|0,fr=R-ri,fg=G-gi,fb=B-bi,o=(ri+(gi+bi*n)*n)*3,X=3,Y=n*3,Z=n*n*3;
      const w0=(1-fg)*(1-fb),w1=fg*(1-fb),w2=(1-fg)*fb,w3=fg*fb,mix=c=>{const p=o+c;return w0*(d[p]*(1-fr)+d[p+X]*fr)+w1*(d[p+Y]*(1-fr)+d[p+Y+X]*fr)+w2*(d[p+Z]*(1-fr)+d[p+Z+X]*fr)+w3*(d[p+Z+Y]*(1-fr)+d[p+Z+Y+X]*fr)};
      const u=mix(0),v=mix(1),t=mix(2);r+=(u-r)*k;g+=(v-g)*k;b+=(t-b)*k;
    }
    a[i]=r*255+.5;a[i+1]=g*255+.5;a[i+2]=b*255+.5;
  }
}
/* ขอบมืด/สว่าง และเม็ดเกรน ทำหลังสี · a = พิกเซลแถบที่เริ่มแถว y0 ของรูปขนาด W×H · ขนาดเกรนเทียบกับด้านยาว จอตัวอย่างกับไฟล์จริงจึงใกล้เคียงกัน */
let _gt=null;
function grainTile(size,rough){      // แผ่นเกรน 1024×1024 ต่อกันได้ไม่เห็นรอย ค่าเฉลี่ย 0 ส่วนเบี่ยงเบน 1
  const key=size.toFixed(3)+'|'+rough;if(_gt?.key===key)return _gt.t;
  const N=1024,M=N-1;let sd=0x1009;const rnd=()=>{sd=sd+0x6D2B79F5|0;let t=Math.imul(sd^sd>>>15,1|sd);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const layer=sg=>{let a=new Float32Array(N*N);for(let i=0;i<a.length;i++)a[i]=rnd()+rnd()+rnd()-1.5;
    if(sg>.25){const r=Math.min(12,Math.ceil(sg*2.5)),w=[];let q=0;for(let i=-r;i<=r;i++)q+=w[i+r]=Math.exp(-i*i/(2*sg*sg));
      for(const st of[0,1]){const o=new Float32Array(N*N);for(let y=0;y<N;y++)for(let x=0;x<N;x++){let s=0;for(let i=-r;i<=r;i++)s+=w[i+r]*(st?a[((y+i)&M)*N+x]:a[y*N+((x+i)&M)]);o[y*N+x]=s/q}a=o}}
    let s=0;for(const v of a)s+=v*v;s=Math.sqrt(s/a.length)||1;return a.map(v=>v/s)};
  const f=layer(size*.5),c=layer(size*1.2),k=.15+.45*rough,t=f.map((v,i)=>(v*(1-k)+c[i]*k)/Math.hypot(1-k,k));_gt={key,t};return t;
}
function applyFx(a,W,H,y0,fx,k){
  if(!fx||!k)return;const h=a.length/4/W,A=(fx.v||0)*k,hx=W/2,hy=H/2,D=Math.hypot(hx,hy),R=Math.max(0,fx.vr||0),e=.35+.65*(fx.vm??.5),f=.02+.63*(fx.vf??.5),lo=Math.max(0,e-f),hi=e+f;
  const sc=Math.max(W,H)/6000,full=1+(fx.gs??25)/25*1.6,cell=full*sc,G=fx.g?fx.g*k*.11*255*Math.min(1,Math.sqrt(cell)*.9+.1):0,T=G?grainTile(Math.max(.3,cell),fx.gf??.5):null;
  for(let y=0,i=0;y<h;y++){const Y=y+y0,dy=Y+.5-hy,ty=(Y&1023)*1024;
    for(let x=0;x<W;x++,i+=4){let r=a[i],g=a[i+1],b=a[i+2];
      if(A){const dx=x+.5-hx,q=(1-R)*Math.hypot(dx/hx,dy/hy)*Math.SQRT1_2+R*Math.sqrt(dx*dx+dy*dy)/D,u=q<=lo?0:q>=hi?1:(q-lo)/(hi-lo),w=u*u*(3-2*u)*A*.9;
        if(w<0){const m=1+w;r*=m;g*=m;b*=m}else{r+=(255-r)*w;g+=(255-g)*w;b+=(255-b)*w}}
      if(T){const l=(.2126*r+.7152*g+.0722*b)/255,n=T[ty+(x&1023)]*G*(.35+2.6*l*(1-l));r+=n;g+=n;b+=n}
      a[i]=r+.5|0;a[i+1]=g+.5|0;a[i+2]=b+.5|0;
      if(r<0)a[i]=0;if(g<0)a[i+1]=0;if(b<0)a[i+2]=0}}
}
/* ---------- Soft Dreamy Portrait: Clarity, Dehaze แล้วตามด้วย Glow · ทำจากพิกเซลเดิมล้วนๆ เป็นสูตรจำลอง ไม่ใช่ Adobe 1:1 ----------
   แผนที่แสงฟุ้งสร้างครั้งเดียวจากรูปย่อทั้งเฟรม (ด้านยาว 640) แล้วอ่านด้วยพิกัดของรูปเต็ม จะแต่งทั้งรูปหรือทีละแถบก็ได้ค่าเดียวกัน ไม่มีรอยต่อ
   ga=Glow gr=Range gs=Spread gw=Warmth gy=แบบ (bloom/diffusion) cl=Clarity dh=Dehaze */
const SK=['ga','gr','gs','gw','gy','cl','dh'],hasSoft=o=>!!o&&!!o.d&&(+o.ga>0||!!+o.cl||!!+o.dh),softOf=o=>hasSoft(o)?Object.fromEntries(SK.map(k=>[k,k==='gy'?o.gy:+o[k]||0])):null;
function softSmall(c){               // c = canvas ของรูปทั้งเฟรมก่อนแต่ง ย่อหรือขยายให้ด้านยาวเท่ากันทุกที่ รัศมีฟุ้งจึงเท่ากันทั้งตาราง รูปเดี่ยว และไฟล์จริง
  const k=640/Math.max(c.width,c.height),o=new OffscreenCanvas(Math.max(1,Math.round(c.width*k)),Math.max(1,Math.round(c.height*k))),x=o.getContext('2d',{willReadFrequently:true});
  x.imageSmoothingQuality='high';x.drawImage(c,0,0,o.width,o.height);return x.getImageData(0,0,o.width,o.height);
}
function boxBlur(a,w,h,r,n){          // เบลอกล่องแนวนอนแล้วแนวตั้ง n = จำนวนช่องต่อพิกเซล ขอบภาพใช้ค่าพิกเซลริม
  const q=2*r+1,b=new Float32Array(a.length),o=new Float32Array(a.length),W=w*n,S=new Float64Array(W);
  for(let y=0;y<h;y++)for(let c=0;c<n;c++){const s=y*W+c;let u=0;for(let k=-r;k<=r;k++)u+=a[s+(k<0?0:k>=w?w-1:k)*n];
    for(let x=0;x<w;x++){b[s+x*n]=u/q;u+=a[s+Math.min(w-1,x+r+1)*n]-a[s+Math.max(0,x-r)*n]}}
  for(let k=-r;k<=r;k++){const s=(k<0?0:k>=h?h-1:k)*W;for(let i=0;i<W;i++)S[i]+=b[s+i]}
  for(let y=0;y<h;y++){const s=y*W,p=Math.min(h-1,y+r+1)*W,m=Math.max(0,y-r)*W;for(let i=0;i<W;i++){o[s+i]=S[i]/q;S[i]+=b[p+i]-b[m+i]}}
  return o;
}
function glowMask(a,w,h,p){           // เก็บเฉพาะส่วนสว่างแล้วเบลอ
  const m=new Float32Array(w*h*3),df=p.gy==='diffusion',t=(df?.51:.77)-p.gr/100*(df?.30:.34),t1=Math.min(1,t+.24);
  for(let i=0,j=0;i<a.length;i+=4,j+=3){const r=a[i]/255,g=a[i+1]/255,b=a[i+2]/255,L=.2126*r+.7152*g+.0722*b,k=ss(t,t1,L);if(k){m[j]=k*(.72*L+.28*r);m[j+1]=k*(.72*L+.28*g);m[j+2]=k*(.72*L+.28*b)}}
  const r=Math.max(1,Math.round(Math.max(w,h)*(.002+.028*(p.gs/100)**1.6)*(df?1.55:1)));let o=m;for(let n=0;n<3;n++)o=boxBlur(o,w,h,r,3);return o;
}
const axis=(n,m)=>{const a=new Int32Array(n),b=new Int32Array(n),f=new Float64Array(n);for(let i=0;i<n;i++){const v=Math.max(0,Math.min(m-1,(i+.5)*m/n-.5));a[i]=v|0;b[i]=Math.min(m-1,a[i]+1);f[i]=v-a[i]}return{a,b,f}};   // ตำแหน่งบนแผนที่ย่อของแต่ละแถวหรือคอลัมน์ในรูปเต็ม
function applyDetail(a,W,H,y0,M,p){
  if(!M.low)return;const h=a.length/4/W,c=p.cl/100,z=p.dh/100,{low:d,w:mw,h:mh}=M,X=axis(W,mw),Y=axis(H,mh);
  for(let y=0,i=0;y<h;y++){const u=Y.a[y+y0]*mw,v=Y.b[y+y0]*mw,fy=Y.f[y+y0];
    for(let x=0;x<W;x++,i+=4){const s=X.a[x],e=X.b[x],fx=X.f[x],q=(d[u+s]*(1-fx)+d[u+e]*fx)*(1-fy)+(d[v+s]*(1-fx)+d[v+e]*fx)*fy,L=lum(a[i],a[i+1],a[i+2]),D=c*.9*(L-q)+z*.65*(L-128);
      for(let k=i;k<i+3;k++)a[k]=Math.round(a[k]+D+z*.2*(a[k]-L))}}
}
function applyGlow(a,W,H,y0,M,p){     // ผสมแบบ screen ทับรูปเดิม ไม่เบลอตัวรูป
  if(!M.glow||!(p.ga>0))return;const h=a.length/4/W,{glow:d,w:mw,h:mh}=M,X=axis(W,mw),Y=axis(H,mh),z=p.ga/100*(p.gy==='diffusion'?.78:.92),t=p.gw/100,F=[1+.22*t,1+.035*t,1-.27*t];
  for(let y=0,i=0;y<h;y++){const u=Y.a[y+y0]*mw,v=Y.b[y+y0]*mw,fy=Y.f[y+y0];
    for(let x=0;x<W;x++,i+=4){const fx=X.f[x],s=(u+X.a[x])*3,e=(u+X.b[x])*3,S=(v+X.a[x])*3,E=(v+X.b[x])*3;
      for(let k=0;k<3;k++){const q=(d[s+k]*(1-fx)+d[e+k]*fx)*(1-fy)+(d[S+k]*(1-fx)+d[E+k]*fx)*fy,g=q*z*F[k];a[i+k]=Math.round(a[i+k]+(255-a[i+k])*(g<0?0:g>.72?.72:g))}}}
}
/* ขั้นตอนแต่งชุดเดียว ใช้ทั้งตาราง รูปเดี่ยว และไฟล์จริง: ออโต้ → Basic/Curve → พรีเซต → ขอบมืด/เกรน → Clarity/Dehaze → Glow
   J = {A ออโต้, B แสง, P พรีเซต, k ความแรง, t ตารางสี, S ค่า Soft, M แผนที่จาก softMaps} · a = แถบที่เริ่มแถว y0 ของรูป W×H */
function develop(a,W,H,y0,J){
  const{A,B,P,k,t}=J;if(A||B||(P&&k))applyColor(a,A,k?P:null,k,B);
  if(t){const[R,G,B]=t;for(let i=0;i<a.length;i+=4){a[i]=R[a[i]];a[i+1]=G[a[i+1]];a[i+2]=B[a[i+2]]}}
  if(P&&k)applyFx(a,W,H,y0,P.fx,k);
  soften(a,W,H,y0,J);
}
function soften(a,W,H,y0,{S,M}){if(S&&M){applyDetail(a,W,H,y0,M,S);applyGlow(a,W,H,y0,M,S)}}
function softMaps(sm,J){              // sm = ผลจาก softSmall · แต่งสีรูปย่อก่อน แล้วจึงหาส่วนสว่าง
  const S=J.S;if(!S)return null;const a=new Uint8ClampedArray(sm.data),w=sm.width,h=sm.height,M={w,h,low:null,glow:null},fx=J.P?.fx;
  develop(a,w,h,0,{...J,S:null,P:J.P&&fx?.g?{...J.P,fx:{...fx,g:0}}:J.P});      // ไม่นับเม็ดเกรนเป็นแสงสว่าง
  if(S.cl||S.dh){const l=new Float32Array(w*h);for(let i=0,j=0;i<a.length;i+=4,j++)l[j]=lum(a[i],a[i+1],a[i+2]);M.low=boxBlur(l,w,h,Math.max(1,Math.round(Math.max(w,h)*.007)),1)}
  if(S.ga>0){applyDetail(a,w,h,0,M,S);M.glow=glowMask(a,w,h,S)}return M;
}
/* พรีเซตที่จำไว้ในเบราว์เซอร์ ใช้ตัวเดียวกันทุกเมนู */
async function readPreset(f,ext){const t=await f.text(),l=/\.cube$/i.test(f.name)?parseCube(t):parseXmp(t,ext);l.name=f.name.replace(/\.[^.]+$/,'');return l}
function savePreset(l){try{const u=new Uint8Array(Uint16Array.from(l.d,x=>x*65535+.5).buffer);let z='';for(let i=0;i<u.length;i+=8192)z+=String.fromCharCode(...u.subarray(i,i+8192));localStorage.setItem('live_ps',JSON.stringify({n:l.n,name:l.name,note:l.note,fx:l.fx||undefined,d:btoa(z)}));return true}catch{return false}}
function loadPreset(){try{const z=JSON.parse(localStorage.getItem('live_ps')||'null');if(!z)return null;const u=Uint8Array.from(atob(z.d),c=>c.charCodeAt(0));return{n:z.n,name:z.name,note:z.note,fx:z.fx||null,d:Float32Array.from(new Uint16Array(u.buffer),x=>x/65535)}}catch{return null}}
