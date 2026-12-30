#!/usr/bin/env python3
"""รวมเมนูที่ใช้ได้โดยไม่ต่อเน็ตเป็น HTML ไฟล์เดียว: python3 offline/build.py [โฟลเดอร์ฟอนต์]  → offline/1009-Studio-offline.html"""
import base64, json, pathlib, re, sys
R = pathlib.Path(__file__).resolve().parent.parent
b64 = lambda b: base64.b64encode(b).decode()
rd = lambda p: (R / p).read_text(encoding='utf-8')
def once(s, a, b):
    assert s.count(a) == 1, (s.count(a), a[:80]); return s.replace(a, b)
st = rd('studio/index.html'); ver = re.search(r'รุ่น ([^<]+)</small>', st).group(1)
fd = R / 'offline' / 'fonts'
RG = {'thai': 'U+02D7,U+0303,U+0331,U+0E01-0E5B,U+200C-200D,U+25CC', 'latin': 'U+0000-00FF,U+2000-200B,U+200E-206F'}
font = ''.join(f'@font-face{{font-family:"Studio Thai";font-weight:{w};src:url(data:font/woff2;base64,{b64((fd / f"sarabun-{k}-{w}-normal.woff2").read_bytes())}) format("woff2");unicode-range:{RG[k]}}}' for w in (400, 700) for k in RG)
presets = json.loads(rd('presets/list.json'))
files = {'logo.webp': ['image/webp', b64((R / 'logo/logo.webp').read_bytes())], 'list.json': ['application/json', b64(json.dumps(presets, ensure_ascii=False).encode())]}
import gzip
for n in ('people.onnx', 'object.onnx', 'ort-wasm-simd.wasm'): files[n] = ['application/octet-stream', b64(gzip.compress((R / 'rim' / n).read_bytes(), 9, mtime=0)), 'gz']
rim = rd('rim/rim.js'); seg = rd('rim/ort.wasm.min.js') + '\n' + once(rd('rim/seg.js'), "importScripts('ort.wasm.min.js');", '')
for q in presets: files[q['file']] = ['text/plain', b64((R / 'presets' / q['file']).read_bytes())]
color = rd('color/color.js'); work = color + '\n' + rim + '\n' + re.sub(r"^importScripts\([^)]*\);", '', rd('color/work.js'), flags=re.M)
assert 'importScripts' not in work and '</script' not in color.lower()
SHIM = '''<meta name="google" content="notranslate"><script>
/* ไฟล์ที่หน้านี้เคยโหลดจากเว็บ ใช้ตัวที่ฝังมาในไฟล์แทน */
{const K=parent.PACK,f0=window.fetch.bind(window),W0=window.Worker;
window.fetch=(u,o)=>{const n=decodeURIComponent(String(u?.url||u)).split('?')[0];if(/^https?:|^blob:|^data:/.test(n))return f0(u,o);const q=K.files[n.split('/').pop()];if(q&&q[2])return Promise.resolve(new Response(new Blob([Uint8Array.from(atob(q[1]),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream('gzip'))));return Promise.resolve(q?new Response(Uint8Array.from(atob(q[1]),c=>c.charCodeAt(0)),{headers:{'Content-Type':q[0]}}):new Response('',{status:404}))};
window.Worker=function(u,o){return new W0(/color\\/work\\.js/.test(u)?K.work():/rim\\/seg\\.js/.test(u)?K.seg():u,o)}}
</script>'''
def page(d):
    s = rd(d + '/index.html').replace('<html lang="th">', '<html lang="th" translate="no" class="notranslate">').replace('"Sarabun"', '"Studio Thai"')
    s = once(s, '<style>', SHIM + '<style>' + font)
    if d == 'edit': s = re.sub(r'<script src="\.\./color/color\.js[^"]*"></script>', lambda m: '<script>' + color + '</script>', s, count=1); s = re.sub(r'<script src="\.\./rim/rim\.js[^"]*"></script>', lambda m: '<script>' + rim + '</script>', s, count=1); assert 'src="../' not in s
    if d == 'photo':
        s = once(s, "    const {FilesetResolver,FaceLandmarker}=await import(CFG.mp);\n    const fs=await FilesetResolver.forVisionTasks(CFG.wasm);\n", "    const kit=await parent.faceKit(),{FaceLandmarker}=await import(kit.mp),fs={wasmLoaderPath:kit.js,wasmBinaryPath:kit.wasm};\n")
        s = once(s, 'modelAssetPath:CFG.model', 'modelAssetBuffer:new Uint8Array(kit.model.slice(0))')
        s = once(s, 'ต้องต่ออินเทอร์เน็ตตอนเปิดโปรแกรม', 'เครื่องนี้ยังไม่ได้เก็บตัวเช็กหลับตา ต่อเน็ตแล้วกดปุ่มมุมขวาบนครั้งเดียว')
    if d == 'copy':
        s = once(s, '<b>Google Drive</b>', '<b>Google Drive *</b> <span class="dim">ใช้ผ่านเว็บตอนมีเน็ต</span>')
        s = once(s, '</body>', "<script>document.addEventListener('click',e=>{if(e.target.id==='b2'){e.stopImmediatePropagation();e.preventDefault();window.open('https://samanit2519.github.io/meeting-notes/copy/','_blank','noopener')}},true)</script></body>")
    return b64(s.encode())
pack = {'files': files, 'work64': b64(work.encode()), 'seg64': b64(seg.encode()), 'pages': {d: page(d) for d in ('copy', 'photo', 'logo', 'edit')}}
MP = re.search(r"MP_VER='([^']+)'", rd('photo/index.html')).group(1)
s = st.replace('"Sarabun"', '"Studio Thai"').replace('../logo/logo.webp', 'data:image/webp;base64,' + files['logo.webp'][1]).replace('<html lang="th">', '<html lang="th" translate="no" class="notranslate">')
s = once(s, '<title>1009 Studio</title>', '<title>1009 Studio ออฟไลน์</title><meta name="google" content="notranslate">')
s = once(s, '<style>', '<style>' + font + '#nalbum,#nvideo{display:none}#face{font-size:13px;padding:5px 10px;border-color:#50555a}#star{padding:3px 16px;background:#141516;color:#a5a8aa;font-size:13px}#star[hidden]{display:none}')
s = once(s, f'รุ่น {ver}</small>', f'ออฟไลน์ รุ่น {ver}</small>')
i = s.index('<nav>'); j = s.index('</nav>', i) + 6
W = 'https://samanit2519.github.io/meeting-notes/'
booth = re.search(r'href="(https://script\.google\.com[^"]+)"', s[i:j]).group(1)
net = lambda u, t: f'<a class="ext" target="_blank" rel="noopener" href="{u}" title="ต้องต่อเน็ต เปิดผ่านเว็บ">{t} *</a>'
s = s[:i] + '<nav><button data-t="copy">1. ก๊อปการ์ด</button><button data-t="photo">2. คัดรูป</button><button data-t="logo">3. ครอป ย่อรูป โลโก้</button>' + net(W + 'pick/admin.html', '4. ลูกค้าเลือกรูป') + net(W + 'pick/admin.html?m=self', '5. คัดรูปส่งลูกค้า') + net(booth, '6. บูธ') + net(W + 'live/', '7. ส่งรูปหน้างาน') + '<button data-t="edit">8. แต่งรูป</button></nav><button id="face"></button>' + s[j:]
s = once(s, '<div id="next" hidden>', '<div id="star" hidden>* ต้องต่อเน็ต เปิดผ่านเว็บ นอกนั้นใช้ได้โดยไม่ต้องมีเน็ต</div><div id="next" hidden>')
s = once(s, "document.querySelector('header').hidden=document.querySelector('main').hidden=false;", "document.querySelector('header').hidden=document.querySelector('main').hidden=$('star').hidden=false;faceState();")
s, n = re.subn(r"f\.onload=\(\)=>ok\(f\);f\.src=`[^`]+`\+?[^;]*?;document", "f.onload=()=>ok(f);f.srcdoc=new TextDecoder().decode(Uint8Array.from(atob(PACK.pages[t]),c=>c.charCodeAt(0)));document", s, count=1); assert n == 1
s = once(s, "let last='photo';try{last=localStorage.getItem('menu')||last}catch{}", "let last='photo';try{last=localStorage.getItem('menu')||last}catch{}if(!PACK.pages[last])last='photo';")
s = once(s, "f.allow='screen-wake-lock; clipboard-write'", "f.allow='screen-wake-lock *; clipboard-write *'")
FACE = '''<script>
window.PACK=%s;
PACK.seg=()=>PACK.surl??=URL.createObjectURL(new Blob([Uint8Array.from(atob(PACK.seg64),c=>c.charCodeAt(0))],{type:'text/javascript'}));
PACK.work=()=>PACK.wurl??=URL.createObjectURL(new Blob([Uint8Array.from(atob(PACK.work64),c=>c.charCodeAt(0))],{type:'text/javascript'}));
/* ตัวเช็กหลับตา (ราว 15 MB) โหลดครั้งแรกที่มีเน็ต แล้วเก็บในเบราว์เซอร์ของเครื่องนี้ */
{const J='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@%s/',SRC={mp:J+'vision_bundle.mjs',js:J+'wasm/vision_wasm_internal.js',wasm:J+'wasm/vision_wasm_internal.wasm',model:'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'},KEY='kit-%s';
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('studio-offline',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const tx=async(m,f)=>{const d=await db();return new Promise((ok,no)=>{const t=d.transaction('k',m),q=f(t.objectStore('k'));t.oncomplete=()=>{d.close();ok(q.result)};t.onerror=t.onabort=()=>{d.close();no(t.error)}})};
let mem=null,job=null;const have=()=>mem?Promise.resolve(mem):tx('readonly',s=>s.get(KEY)).then(v=>mem=v||null,()=>null);
const load=()=>job??=(async()=>{const o={};await Promise.all(Object.entries(SRC).map(async([k,u])=>{const r=await fetch(u);if(!r.ok)throw Error(u+' '+r.status);o[k]=await r.arrayBuffer();if(o[k].byteLength<1000)throw Error(u)}));if(new Uint8Array(o.model)[0]!==80||new Uint8Array(o.model)[1]!==75)throw Error('ไฟล์ตัวเช็กหลับตาไม่สมบูรณ์');mem=o;o.kept=await tx('readwrite',s=>s.put({...o},KEY)).then(()=>true,()=>false);navigator.storage?.persist?.().catch(()=>{});return o})().finally(()=>job=null);
window.faceKit=async()=>{const v=await have()||await load();faceState();const u=(b,t)=>URL.createObjectURL(new Blob([b],{type:t}));PACK.kit??={mp:u(v.mp,'text/javascript'),js:u(v.js,'text/javascript'),wasm:u(v.wasm,'application/wasm'),model:v.model};return PACK.kit};
const b=()=>document.getElementById('face'),say=(t,off)=>{b().textContent=t;b().disabled=!!off};
window.faceState=async(go)=>{
  if(job)return;if(await have()){say(mem.kept===false?'เช็กหลับตา: ใช้ได้จนกว่าจะปิดหน้านี้':'✓ เช็กหลับตาใช้ออฟไลน์ได้',true);return}
  if(!navigator.onLine&&!go){say('เช็กหลับตา: ต่อเน็ตแล้วกดเก็บลงเครื่อง *');b().onclick=()=>faceState(true);return}
  say('กำลังเก็บตัวเช็กหลับตาลงเครื่อง…',true);
  try{await load();faceState()}catch(e){console.warn(e);say('เก็บตัวเช็กหลับตาไม่ได้ กดลองใหม่ *');b().onclick=()=>faceState(true)}
};
addEventListener('online',()=>{if(!document.querySelector('header').hidden)faceState()});}
</script>
''' % (json.dumps(pack, ensure_ascii=False).replace('</', '<\\/'), MP, MP)
k = s.index('<script>'); s = s[:k] + FACE + s[k:]
out = R / 'offline' / '1009-Studio-offline.html'; out.write_text(s, encoding='utf-8'); print(out, len(s.encode()) // 1024, 'KB', 'รุ่น', ver)
