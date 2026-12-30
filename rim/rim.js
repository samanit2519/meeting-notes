/* ---------- ริมไลท์: แสงทองไล้ขอบตัวคน ทำจากพิกเซลเดิม ไม่วาดหน้าใหม่ ----------
   rimGeo(รูปทั้งเฟรมก่อนแต่ง, ขอบคน) ทำครั้งเดียวต่อรูป → rimMap(geo,{k ความแรง,D ความลึก,s ทิศ}) → rimApply ทีละแถบก็ได้ ไม่มีรอยต่อ
   ระยะทุกตัวเทียบกับด้านยาว 2576 จุด จอตัวอย่างกับไฟล์จริงจึงได้หน้าตาเดียวกัน */
const RIM_K=[[0,.35,.7,1.2,2],[0,.4,.85,1.6,2.8]],RIM_D=[[9,17,38],[20,38,75]],SUN_V=[0,.3,.55,.85],RIM_B=[0,.4,1.1,2.4];
const rBlur=(a,w,h,sg)=>{const r=Math.round((Math.sqrt(4*sg*sg+1)-1)/2);if(r<1)return a;for(let i=0;i<3;i++)a=boxBlur(a,w,h,r,1);return a};
function rUp(a,w,h,W,H){const o=new Float32Array(W*H),X=axis(W,w),Y=axis(H,h);for(let y=0,i=0;y<H;y++){const u=Y.a[y]*w,v=Y.b[y]*w,f=Y.f[y];for(let x=0;x<W;x++,i++){const s=X.a[x],e=X.b[x],g=X.f[x];o[i]=(a[u+s]*(1-g)+a[u+e]*g)*(1-f)+(a[v+s]*(1-g)+a[v+e]*g)*f}}return o}
/* ปรับขอบคนให้แนบกับขอบสีจริงในรูป (guided filter แบบสี) */
function rRefine(M,sm,I,W,H){
  const w=M.w,h=M.h,n=w*h,N=13,S=new Float32Array(n*N);
  for(let i=0,j=0;i<n;i++,j+=N){const r=sm[i*4]/255,g=sm[i*4+1]/255,b=sm[i*4+2]/255,p=M.d[i]/255;S[j]=r;S[j+1]=g;S[j+2]=b;S[j+3]=p;S[j+4]=r*p;S[j+5]=g*p;S[j+6]=b*p;S[j+7]=r*r;S[j+8]=r*g;S[j+9]=r*b;S[j+10]=g*g;S[j+11]=g*b;S[j+12]=b*b}
  const R=Math.max(2,Math.round(Math.max(w,h)*.006)),Q=boxBlur(S,w,h,R,N),e=1e-4,C=[0,1,2,3].map(()=>new Float32Array(n));
  for(let i=0,j=0;i<n;i++,j+=N){const r=Q[j],g=Q[j+1],b=Q[j+2],p=Q[j+3],x=Q[j+4]-r*p,y=Q[j+5]-g*p,z=Q[j+6]-b*p,a=Q[j+7]-r*r+e,d=Q[j+8]-r*g,f=Q[j+9]-r*b,k=Q[j+10]-g*g+e,l=Q[j+11]-g*b,m=Q[j+12]-b*b+e,
    A=k*m-l*l,B=f*l-d*m,D=d*l-f*k,E=a*m-f*f,F=d*f-a*l,G=a*k-d*d,t=a*A+d*B+f*D||1e-9,u=(A*x+B*y+D*z)/t,v=(B*x+E*y+F*z)/t,q=(D*x+F*y+G*z)/t;C[0][i]=u;C[1][i]=v;C[2][i]=q;C[3][i]=p-u*r-v*g-q*b}
  const U=C.map(c=>rUp(boxBlur(c,w,h,R,1),w,h,W,H)),o=new Float32Array(W*H);for(let i=0;i<o.length;i++)o[i]=cl(((U[0][i]*I[i*4]+U[1][i]*I[i*4+1]+U[2][i]*I[i*4+2])/255+U[3][i]-.5)*3+.5);return o;
}
/* ระยะจากขอบเข้าไปในตัวคน (ขอบภาพไม่นับเป็นขอบคน) */
function rDist(m,W,H){
  const BIG=1e12,d=new Float64Array(W*H),L=Math.max(W,H),f=new Float64Array(L),v=new Int32Array(L),z=new Float64Array(L+1);for(let i=0;i<d.length;i++)d[i]=m[i]>.5?BIG:0;
  const run=(o,st,n)=>{for(let i=0;i<n;i++)f[i]=d[o+i*st];let k=0;v[0]=0;z[0]=-BIG;z[1]=BIG;for(let q=1;q<n;q++){let s;for(;;){const p=v[k];s=(f[q]+q*q-f[p]-p*p)/(2*q-2*p);if(s<=z[k]&&k>0)k--;else break}if(s<=z[k]){v[k]=q}else{k++;v[k]=q;z[k]=s}z[k+1]=BIG}k=0;for(let q=0;q<n;q++){while(z[k+1]<q)k++;const p=q-v[k];d[o+q*st]=p*p+f[v[k]]}};
  for(let x=0;x<W;x++)run(x,W,H);for(let y=0;y<H;y++)run(y*W,1,W);return Float32Array.from(d,q=>Math.sqrt(Math.min(q,1e9)));
}
function rNoise(u,v,c){const h=(a,b)=>{let t=Math.imul(a+c*911,374761393)+Math.imul(b,668265263)|0;t=Math.imul(t^t>>>13,1274126177);return((t^t>>>16)>>>0)/2147483648-1},x=Math.floor(u),y=Math.floor(v),p=ss(0,1,u-x),q=ss(0,1,v-y);return((h(x,y)*(1-p)+h(x+1,y)*p)*(1-q)+(h(x,y+1)*(1-p)+h(x+1,y+1)*p)*q)*1.7}
const rWarm=I=>{let a=0,b=0;for(let i=0;i<I.length;i+=28){a+=I[i]-I[i+2];b+=I[i]+I[i+1]+I[i+2]}return 1-ss(.06,.28,a/(b||1))};      // รูปที่อุ่นอยู่แล้ว โทนแดดเช้าไม่เติมเหลืองซ้ำ
/* ความฟุ้ง: แสงที่ขอบล้นออกมานุ่มๆ รอบตัว ทำบนแผนที่ย่อ 1/4 จึงเร็ว */
function rBloom(T,W,H,s,bloom){
    const w=Math.max(2,W>>2),h=Math.max(2,H>>2),S=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let a=0;a<4;a++)for(let b=0;b<4;b++)v+=1-T[(Math.min(H-1,y*4+a)*W+Math.min(W-1,x*4+b))*3];S[y*w+x]=v/16}
    const A=rBlur(S,w,h,Math.max(.6,4.5*s)),B=rBlur(S,w,h,Math.max(1,(14+8*bloom)*s)),U=rUp(A.map((v,i)=>v*.55+B[i]*.75),w,h,W,H);for(let i=0;i<U.length;i++){const v=1-Math.exp(-U[i]*bloom);if(v>.004){T[i*3]*=1-v;T[i*3+1]*=1-v*.66;T[i*3+2]*=1-v*.24}}
}
/* มี 2 แบบ: y=0 ขอบนุ่ม (ค่าตั้งต้น) · y=1 แสงวิ่งตามเส้นผม */
const rimGeo=(c,M,y,small)=>y?rimGeoHair(c,M,small?400:1600):rimGeo47(c,M,small?560:1280),rimMap=(G,p)=>G&&(G.y?rimMapHair(G,p):rimMap47(G,p));
function rimGeo47(c,M,max=1280){              // c = canvas ทั้งเฟรมก่อนแต่ง
  if(!M||M.none)return null;const k=Math.min(1,max/Math.max(c.width,c.height)),W=Math.max(1,Math.round(c.width*k)),H=Math.max(1,Math.round(c.height*k)),n=W*H,s=Math.max(W,H)/2576;
  const take=(w,h)=>{const o=new OffscreenCanvas(w,h),x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);return x.getImageData(0,0,w,h).data};
  let q=M;const z=480/Math.max(M.w,M.h),zz=Math.max(W,H)/Math.max(M.w,M.h);if(Math.min(z,zz)<.95){const t=Math.min(z,zz),w=Math.max(2,Math.round(M.w*t)),h=Math.max(2,Math.round(M.h*t));q={w,h,d:rUp(M.d,M.w,M.h,w,h)}}
  const I=take(W,H),m=rRefine(q,take(q.w,q.h),I,W,H),L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=(.299*I[i*4]+.587*I[i*4+1]+.114*I[i*4+2])/255;
  const lo=rBlur(L,W,H,6*s),fine=rBlur(L,W,H,1.1*s),sm=rBlur(m,W,H,16*s),dist=rDist(m,W,H),hair=new Float32Array(n),st=new Float32Array(n),irr=new Float32Array(n),nx=new Float32Array(n),ny=new Float32Array(n),fall=new Float32Array(H);
  for(let y=0,i=0;y<H;y++){fall[y]=1-.55*ss(.6,.95,y/H);const up=y?W:0,dn=y<H-1?W:0;
    for(let x=0;x<W;x++,i++){if(!m[i])continue;hair[i]=(1-ss(.1,.42,L[i]))*m[i];st[i]=Math.max(.42,Math.min(1.6,.8+(fine[i]-lo[i])*17));
      const u=x/s,v=y/s;irr[i]=Math.max(.35,Math.min(1.9,1+.30*rNoise(u/72,v/72,1)+.22*rNoise(u/26,v/26,2)));
      const gx=sm[i+(x<W-1?1:0)]-sm[i-(x?1:0)],gy=sm[i+dn]-sm[i-up],g=Math.hypot(gx,gy)+1e-7;nx[i]=-gx/g;ny[i]=-gy/g}}
  return{W,H,s,y:0,warm:rWarm(I),base:rBlur(L,W,H,38*s),m,dist,hair,st,irr,nx,ny,fall};
}
function rimMap47(G,{k,D,s:side,b:bloom=0}){              // ผลลัพธ์ = ส่วนที่แสงเหลือให้ผ่าน 3 ช่องสี ใช้ผสมแบบ screen
  if(!G||!(k>0))return null;const{W,H,s,m,dist,hair,st,irr,nx,ny,fall}=G,n=W*H,lx=side==='r'?.86:-.86,ly=-.51;let face=new Float32Array(n);
  for(let i=0;i<n;i++)if(m[i])face[i]=ss(-.1,.95,nx[i]*lx+ny[i]*ly);face=rBlur(face,W,H,5*s);
  let I=new Float32Array(n),core=new Float32Array(n);const cw=(4.5+.15*D)*s;
  for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++){if(!m[i]||dist[i]>D*8*s)continue;const f=face[i],h=hair[i],e=Math.max(1.2*s,D*s*(.18+f)*irr[i]*(h*(.55+.45*st[i])+(1-h)*.55)),d=dist[i];
    const c=core[i]=Math.exp(-((d/cw)**1.3))*m[i]*(.05+.95*f)*fall[y],r=Math.exp(-((d/e)**1.15))*m[i]*(.12+.88*f)*fall[y];I[i]=1-Math.exp(-k*(r*(h*st[i]+(1-h)*.8)+1.6*c))}
  I=rBlur(I,W,H,.8*s);const hl=rBlur(core,W,H,8*s),T=new Float32Array(n*3),z=.75*Math.min(k,2);
  for(let i=0;i<n;i++){const q=I[i],h=hair[i],w=ss(.35,.95,q),b=Math.min(.5,hl[i]*z);T[i*3]=(1-.97*q)*(1-b);T[i*3+1]=(1-.97*q*(h*(.46+.36*w)+(1-h)*.82))*(1-b*.66);T[i*3+2]=(1-.97*q*(h*(.11+.35*w)+(1-h)*.46))*(1-b*.25)}
  if(bloom>0)rBloom(T,W,H,s,bloom);return{W,H,T};
}
function rimGeoHair(c,M,max=1600){              // c = canvas ทั้งเฟรมก่อนแต่ง
  if(!M||M.none)return null;const k=Math.min(1,max/Math.max(c.width,c.height)),W=Math.max(1,Math.round(c.width*k)),H=Math.max(1,Math.round(c.height*k)),n=W*H,s=Math.max(W,H)/2576;
  const take=(w,h)=>{const o=new OffscreenCanvas(w,h),x=o.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(c,0,0,w,h);return x.getImageData(0,0,w,h).data};
  let q=M;const z0=Math.min(480,Math.max(W,H))/Math.max(M.w,M.h);if(z0<.95){const w=Math.max(2,Math.round(M.w*z0)),h=Math.max(2,Math.round(M.h*z0));q={w,h,d:rUp(M.d,M.w,M.h,w,h)}}
  const I=take(W,H),m=rRefine(q,take(q.w,q.h),I,W,H),L=new Float32Array(n);for(let i=0;i<n;i++)L[i]=(.299*I[i*4]+.587*I[i*4+1]+.114*I[i*4+2])/255;
  const inv=m.map(v=>1-v),din=rDist(m,W,H),dout=rDist(inv,W,H),sm=rBlur(m,W,H,14*s),lo=rBlur(L,W,H,4.5*s),dd=new Float32Array(n);{const mm=m.map(v=>v>.6?v:0);for(const[sg,fn]of[[4.5*s,(i,v)=>{if(m[i]>.35)lo[i]=v}]]){const a=rBlur(L.map((v,i)=>v*mm[i]),W,H,sg),b=rBlur(mm,W,H,sg);for(let i=0;i<n;i++)if(b[i]>.02)fn(i,a[i]/b[i])}}
  for(let i=0;i<n;i++)dd[i]=Math.min(.02,(L[i]-lo[i])**2);
  const sd=rBlur(dd,W,H,9*s),dk=new Float32Array(n);for(let i=0;i<n;i++){sd[i]=Math.sqrt(sd[i]);dk[i]=(1-ss(.17,.36,lo[i]))*(m[i]>.6?1:0)}
  const sdw=(()=>{const a=rBlur(sd.map((v,i)=>v*(m[i]>.6?dk[i]:0)),W,H,34*s),b=rBlur(dk,W,H,34*s);return a.map((v,i)=>b[i]>.01?v/b[i]:0)})();
  const near=rBlur(dk,W,H,18*s),ma=rBlur(m.map(v=>v>.6?1:0),W,H,6*s),da=rBlur(dk,W,H,6*s);for(let i=0;i<n;i++)dk[i]=ma[i]>.01?Math.min(1,da[i]/ma[i]):0;        // ความเป็นผมไหลออกไปถึงขอบนอกสุด
  /* แนวเส้นผม: ทิศที่ความสว่างเปลี่ยนน้อยที่สุดรอบจุดนั้น */
  const f=rBlur(L,W,H,1.2*s),xx=new Float32Array(n),yy=new Float32Array(n),xy=new Float32Array(n);
  for(let y=1;y<H-1;y++)for(let x=1,i=y*W+1;x<W-1;x++,i++){if(m[i]<.3)continue;const a=f[i+1]-f[i-1],b=f[i+W]-f[i-W];xx[i]=a*a;yy[i]=b*b;xy[i]=a*b}
  const A=rBlur(xx,W,H,8*s),B=rBlur(yy,W,H,8*s),C=rBlur(xy,W,H,8*s),IN=170*s,OUT=46*s,Q=[],st=new Float32Array(n),wd=new Float32Array(n),face=[new Float32Array(n),new Float32Array(n)],hair=new Float32Array(n),fly=new Float32Array(n),fall=new Float32Array(H);
  const N=Math.max(3,Math.round(26*s)),zz=i=>{const v=(L[i]-lo[i])/Math.max(sd[i],.008);return v<-2.5?-2.5:v>2.5?2.5:v},wn=(x,y)=>{let t=Math.imul(x+7,374761393)+Math.imul(y+3,668265263)|0;t=Math.imul(t^t>>>13,1274126177);return((t^t>>>16)>>>0)/2147483648-1};
  let S1=0,S2=0,cnt=0;
  for(let y=0,i=0;y<H;y++){fall[y]=1-.55*ss(.6,.95,y/H);const up=y?W:0,dn=y<H-1?W:0;
    for(let x=0;x<W;x++,i++){const a=m[i]>.12;if(a?din[i]>IN:dout[i]>OUT)continue;Q.push(i);
      const gx=sm[i+(x<W-1?1:0)]-sm[i-(x?1:0)],gy=sm[i+dn]-sm[i-up],g=Math.hypot(gx,gy)+1e-6;face[0][i]=ss(-.05,.95,(gx*.86+gy*.51)/g);face[1][i]=ss(-.05,.95,(-gx*.86+gy*.51)/g);
      if(!a){if(near[i]>.04)fly[i]=ss(.5,1.7,-zz(i))*ss(.012,.04,sd[i])*ss(.04,.22,near[i])*Math.exp(-dout[i]/(26*s));continue}
      hair[i]=dk[i]*ss(.007,.013,sdw[i]);if(hair[i]<.02)continue;
      const t=.5*Math.atan2(2*C[i],A[i]-B[i])+Math.PI/2;let u=0,v=0;const ed=Math.exp(-din[i]/(22*s)),na=1.3+2.2*ed,nb=1-.75*ed;                       // เดินตามเส้นไปสองทาง เก็บค่าสว่างของเส้นจริง
      for(const d of[1,-1]){let X=x,Y=y,cx=Math.cos(t)*d,cy=Math.sin(t)*d;for(let j=0;j<N;j++){const p=(Y+.5|0)*W+(X+.5|0);u+=zz(p)*nb+na*wn(X+.5|0,Y+.5|0);v++;const a2=.5*Math.atan2(2*C[p],A[p]-B[p])+Math.PI/2;let nx=Math.cos(a2),ny=Math.sin(a2);if(nx*cx+ny*cy<0){nx=-nx;ny=-ny}cx=nx;cy=ny;X+=cx;Y+=cy;if(X<0||Y<0||X>W-1.5||Y>H-1.5||m[(Y+.5|0)*W+(X+.5|0)]<.12)break}}
      u/=v;st[i]=u;S1+=u;S2+=u*u;cnt++}}
  const mu=S1/(cnt||1),dv=Math.sqrt(Math.max(1e-6,S2/(cnt||1)-mu*mu));for(const i of Q)if(hair[i]>.02)st[i]=(st[i]-mu)/dv/(1+.35*Math.exp(-din[i]/(22*s)));const sw=rBlur(st,W,H,3.2*s);for(const i of Q)wd[i]=Math.exp(Math.max(-1.1,Math.min(1,sw[i]*1.1)));
  const F=face.map(a=>rBlur(a,W,H,5*s));
  const dm=rBlur(din,W,H,1.1);for(let i=0;i<n;i++)if(m[i]>.12)din[i]=Math.max(0,dm[i]-1*(1-m[i]));
  const warm=rWarm(I);
  return{W,H,s,y:1,warm,m,dk,din,dout,hair,st,wd,fly,F,fall,Q:Int32Array.from(Q),base:rBlur(L,W,H,38*s)};
}
/* ผลลัพธ์ = ส่วนที่แสงเหลือให้ผ่าน 3 ช่องสี ใช้ผสมแบบ screen */
function rimMapHair(G,{k,D,s:side,b:bloom=0}){
  if(!G||!(k>0))return null;const{W,H,s,m,din,dout,hair,st,wd,fly,F,fall,Q}=G,f=F[side==='r'?1:0],T=new Float32Array(W*H*3).fill(1),K=k;
  for(const i of Q){
    const y=i/W|0,e=f[i],h=hair[i],g=fall[y];if(e<.01)continue;
    if(m[i]<=.12){const a=Math.min(.92,(1-Math.exp(-K*1.5))*fly[i]*e*g*1.25);if(a>.01){T[i*3]=1-a;T[i*3+1]=1-a*.74;T[i*3+2]=1-a*.32}continue}
    const d=din[i];let r=0,q=0,b=0;
    if(h>.02){                               // ผม: สว่างเฉพาะเส้นที่รับแสง ช่องระหว่างเส้นยังดำ แต่ละเส้นลึกไม่เท่ากัน
      const dep=D*s*(.12+e)*wd[i],v=ss(-.2,2,st[i]),w=Math.exp(-((d/dep)**1.15))*e*g,edge=Math.exp(-d/(13*s))*e*g,a=1-Math.exp(-K*(w*(.05+3.4*v*v)+edge*(.34+3.6*v*v))),t=ss(.75,1,a);
      r=a*.99;q=a*(.45+.06*v+.25*t);b=a*(.05+.22*t);r*=h;q*=h;b*=h}
    if(h<.98){                               // เสื้อผ้าและผิว: เส้นขอบบางคม แล้วจางเข้าไปนิดเดียว
      const a=(1-Math.exp(-K*(1.9*Math.exp(-((d/(3.4*s+D*s*.07))**1.5))+.20*Math.exp(-d/(D*s*.75)))*e**1.4*g))*(1-h);const y2=G.dk[i];r+=a*.96;q+=a*(.80-.22*y2);b+=a*(.50-.30*y2)}
    const z=h>.5?ss(.45,.95,m[i]):ss(.1,.6,m[i]);T[i*3]=1-Math.min(.98,r*z);T[i*3+1]=1-Math.min(.98,q*z);T[i*3+2]=1-Math.min(.98,b*z)}
  if(bloom>0)rBloom(T,W,H,s,bloom);
  return{W,H,T};
}
/* โทนแดดเช้า: เปิดเงาที่หน้า เพิ่มความอุ่น และแดดฟุ้งจากมุมบนฝั่งที่แสงมา (เบาลงตรงตัวคน) · v = 0-1 */
function sunApply(a,W,H,y0,G,v,side){
  if(!G||!(v>0))return;const h=a.length/4/W,{W:w,base,m}=G,hot=.25+.75*G.warm,X=axis(W,w),Y=axis(H,G.H);
  for(let y=0,i=0;y<h;y++){const u=Y.a[y+y0]*w,q=Y.b[y+y0]*w,f=Y.f[y+y0],ty=((y+y0)/H+.02)*(H>W?1.2:1);
    for(let x=0;x<W;x++,i+=4){const g=X.f[x],A=u+X.a[x],B=u+X.b[x],C=q+X.a[x],D=q+X.b[x],mix=t=>(t[A]*(1-g)+t[B]*g)*(1-f)+(t[C]*(1-g)+t[D]*g)*f,b=mix(base),p=mix(m),tx=(side==='r'?1-x/W:x/W)+.02,sun=Math.exp(-(tx*tx+ty*ty)/.19)*(1-.85*p)*v*(.45+.4*G.warm);
      const l=1+v*(.20*(1-ss(.35,.85,b))*ss(.05,.28,b)-.05*(1-p));let R=a[i]/255*l*(1+.04*v*hot),Q=a[i+1]/255*l*(1+.005*v),Z=a[i+2]/255*l*(1-(.07-.04*p)*v*hot);
      R*=1+.42*sun;Q*=1+.24*sun;Z*=1+.02*sun;const o=sun*sun*.5;R=1-(1-Math.min(1,R))*(1-o);Q=1-(1-Math.min(1,Q))*(1-o*.72);Z=1-(1-Math.min(1,Z))*(1-o*.34);
      const L=.299*R+.587*Q+.114*Z,sa=1+.05*v*(1-p*.7),c=t=>{t=L+(t-L)*sa;if(t>.82)t=.82+.18*Math.tanh((t-.82)/.18);t=t<0?0:t;return t+.28*v*(t-.5)*t*(1-t)};a[i]=c(R)*255+.5;a[i+1]=c(Q)*255+.5;a[i+2]=c(Z)*255+.5}}
}
function rimApply(a,W,H,y0,R){
  if(!R)return;const h=a.length/4/W,{T,W:w}=R,X=axis(W,w),Y=axis(H,R.H);
  for(let y=0,i=0;y<h;y++){const u=Y.a[y+y0]*w,v=Y.b[y+y0]*w,f=Y.f[y+y0];
    for(let x=0;x<W;x++,i+=4){const g=X.f[x],p=(u+X.a[x])*3,q=(u+X.b[x])*3,P=(v+X.a[x])*3,Q=(v+X.b[x])*3;if(T[p]>.998&&T[Q]>.998&&T[q]>.998&&T[P]>.998)continue;
      for(let c=0;c<3;c++)a[i+c]=255.5-(255-a[i+c])*((T[p+c]*(1-g)+T[q+c]*g)*(1-f)+(T[P+c]*(1-g)+T[Q+c]*g)*f)}}
}
