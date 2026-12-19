import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { mergeGeometries, mergeVertices } from './vendor/BufferGeometryUtils.js';
import { Licht, mitLicht } from './licht.js';
import { zeichne as seqZeichne, bewegt as seqBewegt, zustand as seqZustand, outroZeit, VERSATZ } from './sequenz.js';

import VAR from './daten/varianten.json' with { type: 'json' };

/* ================================================================
   STAND V3 „Raum in Violett“, Mappe für den Messebauer: zwei Varianten aus daten/varianten.json.
   v3 = Variante A (Screen 1 am Gang, Seitenscreens, Weinkühler mittig hinten)
   v3b = Variante B (Screen an der Rückwand, Weinkühler links, keine Seitenscreens)
   Alle Maße in Metern. x −1,5 links … +1,5 rechts (Blick vom Gang), z −2 Rückwand … +2 Gangkante, y hoch.
   Höhen gelten über dem Teppich (Teppich-Oberkante y = 0,006).
   ================================================================ */
const Q0=new URLSearchParams(location.search), H0=new URLSearchParams(location.hash.slice(1));
const VARIANTE=(Q0.get('variante')||H0.get('variante')||window.VARIANTE||'v3').toLowerCase()==='v3b'?'v3b':'v3';
const VA=VAR[VARIANTE], VG=VAR.gemeinsam, RAD=Math.PI/180;
const B0=.006;
const STAND={
  b:VG.stand.b, t:VG.stand.t, wand:2.5,
  saeule:VG.saeule,
  /* Wände: freistehende Textilspannrahmen (SEG), Aluprofil 4 cm, Stoff rein Violett #3D2667 ohne Motiv, NICHT hinterleuchtet.
     Systemhöhe 2,50 m, 3 cm vor der Messewand. Die Rückwand steht 1 cm vor der Säule (Säule 0,43 tief), ihre Stofffläche liegt bei z = −1,52.
     Rahmenbreite seitlich 4 × 0,935 m, hinten 3 Felder, Stöße bündig mit 2 mm Fuge. Vorn ein flaches Abschlussprofil */
  pop:{tief:VG.wand.tief, luft:VG.wand.luft, h:VG.wand.h, rueck:VG.wand.rueck, vorn:VG.wand.vorn, profil:.03},
  /* Weinklimaschrank: Bestandsgerät SANNIS, Richtmaß 0,60 × 0,65 × 1,80 */
  wein:{...VG.wein, ...VA.wein},
  theke:{...VG.theke, ...VA.theke},
  /* Hocker (Samt, Trommelform) und kleine Ablagetische, alle Weiß */
  hocker:VA.hocker.map(([x,z])=>({x,z,d:VG.hocker.d,h:VG.hocker.h,f:'weiss'})),
  tische:VA.tische.map(([x,z])=>({x,z,d:VG.tisch.d,h:VG.tisch.h})),
  /* Museumsstele: Weiß matt, 0,40 × 0,40 × 1,00, Vorderkante 0,60 hinter der Gangkante. Glashaube 0,32 × 0,32 × 0,42. Stele und Haube hinten offen */
  stele:{x:VG.stele.x, z:VG.stele.z, b:VG.stele.b, h:VG.stele.h, fuge:.015}, haube:{b:VG.stele.haube.b, h:VG.stele.haube.h, d:.006},
  screen1:VA.screen1, seite:VA.seite, rueck:VA.rueckscreen,
  strom:VG.strom,
  /* Licht von oben: Spot auf die Flasche, Downlights unter der Blende, Wandfluter an Auslegern auf den Rahmen. k = [Kegel außen, innen (cos), Größe], c = Farbe und Stärke */
  strahler:VA.strahler,
  menschen:VA.menschen,
};
const POP=STAND.pop, IN=STAND.b/2-POP.luft-POP.tief;   // Innenkante der Stoffwände: x = ±1,43
const WE=STAND.wein, WRY=(WE.ry||0)*RAD, WZ=WE.z, WGR=lage0(WE.x,0,WE.z,WRY);   // Weinkühler: Mitte und Drehung aus den Varianten
const WZ1=WZ-WE.t/2, WZ0=WZ+WE.t/2;   // nur für Variante A (ungedreht): Rückseite und Front
const TH=STAND.theke, THRY=(TH.ry||0)*RAD;
const ST=STAND.stele, STZ0=ST.z-ST.b/2, STZ1=ST.z+ST.b/2, STO=B0+ST.h;   // Stele, STO Oberkante
function lage0(x,y,z,ry){ return new THREE.Matrix4().makeRotationY(ry).setPosition(x,y,z); }
const ANSICHT={   // p Kamera, z Blickziel; h = Hochformat
  gang:   {p:[0,1.65,6.5], z:[-.05,1.12,-.1], f:1.2, fs:1.14, h:{p:[-.30,1.60,9.0],z:[-.20,1.15,-.1]}},
  oben:   {p:[0,15.4,2.6], z:[0,.3,.10], f:.58, h:{p:[0,17.5,2.9],z:[0,.3,.1]}},
  vitrine:{p:[.45,1.40,1.95], z:[0,1.235,1.20], f:.90, h:{p:[.50,1.40,2.05],z:[0,1.20,1.20]}},
  lounge: {p:[0,1.30,.98], z:[0,.73,-.60], f:2.12, h:{p:[0,1.30,.98],z:[0,.85,-.6]}},
  stele:  {p:[-.55,1.30,-.25], z:[0,.75,1.20], f:1.25, h:{p:[-.5,1.3,-.3],z:[0,.8,1.2]}},
  hocker: {p:[0,2.05,1.05], z:[0,.40,-.70], f:1.45},
  eingang:VARIANTE==='v3'?{p:[.55,1.62,4.05], z:[-1.00,1.28,2.06], h:{p:[.35,1.62,4.6],z:[-1.0,1.25,2.06]}}
                         :{p:[1.15,1.62,3.9], z:[-.75,1.05,-.15], h:{p:[.9,1.62,4.5],z:[-.75,1.05,-.15]}},
};
if(VARIANTE==='v3b'){ ANSICHT.lounge={p:[.12,1.32,1.12], z:[.62,.80,-.85], f:1.75, h:{p:[.12,1.32,1.12],z:[.62,.85,-.85]}}; }
const RUNDGANG=VARIANTE==='v3'?[  // 30 Sekunden: Gang → Stele → Seitenscreen links → Lounge und Weinkühler → Seitenscreen rechts → zurück
  [[0,1.65,6.5],[-.05,1.12,-.1]],[[.35,1.55,3.2],[0,1.2,1.2]],[[.55,1.45,2.15],[0,1.16,1.2]],[[.62,1.52,1.05],[-1.43,1.55,.5]],
  [[.45,1.50,.55],[-.7,.75,-.8]],[[0,1.48,.35],[0,1.05,-1.0]],[[-.45,1.50,.55],[.7,.75,-.8]],[[-.62,1.52,1.05],[1.43,1.55,.5]],
  [[-.55,1.60,2.2],[0,1.15,.4]],[[-.4,2.6,4.8],[0,1.0,.2]],[[0,1.65,6.5],[-.05,1.12,-.1]],
]:[  // Variante B: Gang → Stele → Screen an der Rückwand → Weinkühler und Theke links → Lounge rechts → zurück
  [[0,1.65,6.5],[-.05,1.12,-.1]],[[.35,1.55,3.2],[0,1.2,1.2]],[[.55,1.45,2.15],[0,1.16,1.2]],[[.2,1.5,.9],[0,1.3,-1.5]],
  [[.35,1.50,.2],[-1.1,1.0,-.8]],[[0,1.48,.35],[-1.1,.95,-.2]],[[-.45,1.50,.5],[.9,.6,-.5]],[[-.5,1.52,.9],[.9,.7,.2]],
  [[-.55,1.60,2.2],[0,1.15,.4]],[[-.4,2.6,4.8],[0,1.0,.2]],[[0,1.65,6.5],[-.05,1.12,-.1]],
];
const SORTEN=['nativ','zimt','sternanis','basilikum','rosmarin','chili','kurkuma','ingwer','kokos','kardamom'];

/* ---------------------------------------------------------------- Zustand aus der Adresse */
const Q=new URLSearchParams(location.search), SHOT=Q.get('shot')==='1', RUHIG=matchMedia('(prefers-reduced-motion: reduce)').matches;
const an=(k,v)=>Q.has(k)?!['0','aus','nein'].includes(Q.get(k)):v;
const wahl=(v,d,l)=>{ v=(v||'').toLowerCase().replace('ß','ss'); return l.includes(v)?v:d; };
const Z={ansicht:ANSICHT[Q.get('ansicht')]?Q.get('ansicht'):ANSICHT[H0.get('ansicht')]?H0.get('ansicht'):'gang',
  menschen:{'0':'aus',aus:'aus',team:'team'}[Q.get('menschen')]||'alle', blende:an('blende',true), boden:'violett', halle:an('halle',true), masse:an('masse',false)||H0.get('masse')==='an',
  hocker:'weiss', wand:'violett', licht:'konzept', variante:VARIANTE};
const MOBIL=matchMedia('(pointer: coarse)').matches||innerWidth<760;
const BACKEN=Q.has('backen');
const SEQ_FEST=Q.has('seq')?+Q.get('seq'):(SHOT?24.6:null), VID_FEST=Q.has('vt')?+Q.get('vt'):(SHOT?2.6:null);

/* ---------------------------------------------------------------- Dateien: eingebettet oder über http */
const EIN=window.EINGEBETTET||null;
const url=p=>EIN?(EIN[p]||null):p;
const tl=new THREE.TextureLoader();
function tex(p,o={}){ const u=url(p); if(!u) return Promise.resolve(null); return new Promise(res=>tl.load(u,t=>{ t.colorSpace=o.roh?THREE.NoColorSpace:THREE.SRGBColorSpace; t.anisotropy=ANI; if(o.rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;} res(t); },undefined,()=>res(null))); }
const ladeBild=p=>new Promise(r=>{ const u=url(p); if(!u) return r(null); const i=new Image(); i.onload=()=>r(i); i.onerror=()=>r(null); i.src=u; });

/* ---------------------------------------------------------------- Bühne */
const canvas=document.getElementById('gl');
let renderer;
try{ renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:SHOT}); }
catch(e){ document.body.classList.add('nogl'); throw e; }
const ANI=Math.min(8,renderer.capabilities.getMaxAnisotropy());
renderer.toneMapping=THREE.NeutralToneMapping; renderer.toneMappingExposure=1.36; renderer.outputColorSpace=THREE.SRGBColorSpace; renderer.info.autoReset=false;
const scene=new THREE.Scene(), camera=new THREE.PerspectiveCamera(38,1,.03,90);
const steuer=new OrbitControls(camera,canvas);
Object.assign(steuer,{enableDamping:true,dampingFactor:.085,zoomToCursor:true,minDistance:.22,maxDistance:22,maxPolarAngle:Math.PI*.6,rotateSpeed:.55,zoomSpeed:.9,panSpeed:.7});
const L=new Licht(renderer); if(BACKEN) L.ziel=+Q.get('backen')||900; else if(Q.has('spp')) L.ziel=+Q.get('spp'); else if(MOBIL) L.ziel=200;
const gruppen={}; const gruppe=n=>gruppen[n]||(gruppen[n]=scene.add(new THREE.Group()).children.at(-1));
const C=h=>new THREE.Color(h), lin=h=>{const c=C(h);return[c.r,c.g,c.b];};
const V3=(x,y,z)=>new THREE.Vector3(x,y,z);

/* ---------------------------------------------------------------- Umgebung für Glanzlichter */
function umgebung(unten){
  const s=new THREE.Scene(), add=(w,h,x,y,z,rx,ry,f)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(f,f,f*1.02),side:THREE.DoubleSide}));m.position.set(x,y,z);m.rotation.set(rx,ry,0);s.add(m);return m;};
  s.add(new THREE.Mesh(new THREE.BoxGeometry(40,30,40),new THREE.MeshBasicMaterial({color:new THREE.Color(.10,.10,.11),side:THREE.BackSide})));
  for(let i=-2;i<=2;i++) add(1.1,30,i*5,9,0,Math.PI/2,0,4.2);
  add(10,6,-11,2,2,0,Math.PI/2,.75); add(10,6,11,2,2,0,-Math.PI/2,.6); add(16,5,0,1,-12,0,0,.55); add(3,8,-7,4,9,0,Math.PI*.8,3.2);
  const b=add(40,40,0,-3,0,-Math.PI/2,0,.12); b.material.color.set(unten);
  const g=new THREE.PMREMGenerator(renderer), t=g.fromScene(s,.03).texture; g.dispose(); return t;
}
const UMG={violett:umgebung('#262629'),ohne:umgebung('#232325')}; scene.environment=UMG[Z.boden];

/* ---------------------------------------------------------------- Materialien */
const M={};
function mat(n,modus,p,extra){ const m=mitLicht(new THREE.MeshStandardMaterial(p),modus,L,extra||{}); m.userData.modus=modus; M[n]=m; return m; }
mat('wandL','f',{color:'#f1f0f3',roughness:.62,envMapIntensity:.35}); mat('wandR','f',{color:'#f1f0f3',roughness:.62,envMapIntensity:.35}); mat('wandH','f',{color:'#f1f0f3',roughness:.62,envMapIntensity:.35});
mat('profilL','p',{color:'#e0e1e5',roughness:.42,metalness:.3}); mat('profilR','p',{color:'#e0e1e5',roughness:.42,metalness:.3}); mat('profilH','p',{color:'#e0e1e5',roughness:.42,metalness:.3});
mat('saeule','f',{color:'#dcdce0',roughness:.7,envMapIntensity:.3});
mat('weiss','f',{color:'#f4f3f6',roughness:.38,envMapIntensity:.6});
/* Stoffwand: gespanntes Textil, matt, Violett #3D2667. Streiflicht hebt das Gewebe leicht an, damit die Fläche als Farbe lesbar bleibt */
const STOFF_FRAG='float sw=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.); totalEmissiveRadiance+=diffuseColor.rgb*giE*(.16+.42*pow(sw,2.));';
for(const k of['L','R','H']){ mat('stoff'+k,'f',{color:'#3D2667',roughness:.93,envMapIntensity:.12},{key:'sf',frag:STOFF_FRAG}); mat('stoffP'+k,'p',{color:'#3D2667',roughness:.93,envMapIntensity:.12},{key:'sfp',frag:STOFF_FRAG}); mat('fuge'+k,'p',{color:'#140c22',roughness:.9,envMapIntensity:0}); }
/* Stele: Eisweiß #FAFBFF, matt, scharfkantig */
mat('stele','f',{color:'#f6f6fa',roughness:.82,envMapIntensity:.35});
const TEPPICH='#4a4a50', TEPPICH_RUECK='#36363b';   // Messeteppich Anthrazit (Nadelfilz), Farbe nach Musterkarte der Messe
mat('teppich','f',{color:TEPPICH,roughness:1,envMapIntensity:0},{key:'tep',frag:'float tw=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.); totalEmissiveRadiance+=diffuseColor.rgb*giE*(.10+.55*tw*tw*tw);'});
mat('matt','p',{vertexColors:true,roughness:.82,envMapIntensity:.45});
mat('stoff','p',{vertexColors:true,roughness:.88,envMapIntensity:.55},{key:'stoff',frag:'float sw=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.); totalEmissiveRadiance+=giE*(vec3(.030,.029,.033)+diffuseColor.rgb*.4)*pow(sw,2.2);'});
mat('satin','p',{vertexColors:true,roughness:.36,envMapIntensity:.8});
mat('seide','p',{vertexColors:true,roughness:.40,envMapIntensity:.75});
mat('glanz','p',{vertexColors:true,roughness:.10,envMapIntensity:1});
mat('metall','p',{vertexColors:true,roughness:.26,metalness:1,envMapIntensity:1.1});
/* Braunglas mit Öl: dunkler Kern, golden im Durchlicht (Verlauf steckt in den Eckpunktfarben) */
mat('flasche','p',{vertexColors:true,roughness:.07,envMapIntensity:1.25},{key:'fl',frag:'float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.); totalEmissiveRadiance+=vColor*pow(nv,2.1)*(.10+.95*dot(giE,vec3(.333))); diffuseColor.rgb=vec3(.012,.006,.002);'});
mat('leucht','p',{vertexColors:true,roughness:.6},{key:'le',frag:'totalEmissiveRadiance+=vColor*.95;'});
mat('gast','p',{color:'#d9d7de',roughness:.9,envMapIntensity:.3,transparent:true,opacity:.95,depthWrite:false},{key:'ga',frag:'float gw=1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.); diffuseColor.a=mix(opacity,.97,pow(gw,2.2));'});
mat('nachbar','f',{vertexColors:true,roughness:.75,envMapIntensity:.3});
const tiefe=new THREE.MeshBasicMaterial({colorWrite:false});
const glasMat=new THREE.MeshPhysicalMaterial({color:'#ffffff',roughness:.03,transparent:true,opacity:.07,envMapIntensity:1.6,depthWrite:false,side:THREE.DoubleSide});
const glasKante=new THREE.MeshBasicMaterial({color:'#cfe3de',transparent:true,opacity:.55});
const wasserMat=new THREE.MeshPhysicalMaterial({color:'#eaf2f6',roughness:.05,transparent:true,opacity:.22,envMapIntensity:1.2,depthWrite:false});
const trinkglas=new THREE.MeshPhysicalMaterial({color:'#ffffff',roughness:.02,transparent:true,opacity:.16,envMapIntensity:2.0,depthWrite:false,side:THREE.DoubleSide});

/* ---------------------------------------------------------------- Bauteile sammeln */
const eimer=new Map(); const offen=[];      // offen: Flächen, deren Atlas-UV erst nach dem Packen feststeht
function inEimer(geo,m,g){ const k=g+'|'+m; if(!eimer.has(k)) eimer.set(k,[]); eimer.get(k).push(geo); }
function faerben(g,f){ const c=f.isColor?f:C(f), n=g.attributes.position.count, a=new Float32Array(n*3); for(let i=0;i<n;i++) a.set([c.r,c.g,c.b],i*3); g.setAttribute('color',new THREE.BufferAttribute(a,3)); return g; }
function ohneIdx(g){ return g.index?g:mergeVertices(g,1e-5); }
/* Eckpunkt-Teil: Geometrie, Material, Farbe, Gruppe, Lage */
const _m=new THREE.Matrix4(), _q=new THREE.Quaternion(), _e=new THREE.Euler();
function lage(x,y,z,ry=0,rx=0,rz=0,s=1){ _e.set(rx,ry,rz,'YXZ'); return new THREE.Matrix4().compose(V3(x,y,z),_q.setFromEuler(_e),typeof s==='number'?V3(s,s,s):V3(...s)); }
function teil(geo,m,farbe,g,matrix){
  geo=geo.clone(); geo.deleteAttribute('uv'); if(matrix) geo.applyMatrix4(matrix); geo=ohneIdx(geo); if(M[m].vertexColors&&!geo.attributes.color) faerben(geo,farbe||'#fff');
  for(const k of Object.keys(geo.attributes)) if(!['position','normal','color'].includes(k)) geo.deleteAttribute(k);
  geo.setAttribute('aLM',L.punkte(geo.attributes.position.array.slice(),geo.attributes.normal.array.slice())); inEimer(geo,m,g); return geo;
}
/* Quader mit Lichtfeldern. seiten: Teilmenge von 'xXyYzZ' (klein = negative Seite) */
const ACHSE={X:[[1,0,0],[0,0,-1],[0,1,0]],x:[[-1,0,0],[0,0,1],[0,1,0]],Y:[[0,1,0],[1,0,0],[0,0,-1]],y:[[0,-1,0],[1,0,0],[0,0,1]],Z:[[0,0,1],[1,0,0],[0,1,0]],z:[[0,0,-1],[-1,0,0],[0,1,0]]};
function flaeche(o,u,v,m,g,dichte,det,mapM=1,farbe){
  const f=L.feld(o,u,v,dichte,det), n=u.clone().cross(v).normalize(), geo=new THREE.BufferGeometry(), p=[o,o.clone().add(u),o.clone().add(u).add(v),o.clone().add(v)];
  geo.setAttribute('position',new THREE.Float32BufferAttribute(p.flatMap(a=>a.toArray()),3)); geo.setAttribute('normal',new THREE.Float32BufferAttribute([n,n,n,n].flatMap(a=>a.toArray()),3));
  const lu=u.length()/mapM, lv=v.length()/mapM; geo.setAttribute('uv',new THREE.Float32BufferAttribute(lu>=lv?[0,0,lu,0,lu,lv,0,lv]:[0,0,0,lu,lv,lu,lv,0],2)); geo.setIndex([0,1,2,0,2,3]); if(M[m].vertexColors) faerben(geo,farbe||'#fff');
  const a=new THREE.BufferAttribute(new Float32Array(8),2); geo.setAttribute('aLM',a); offen.push(()=>[[0,0],[1,0],[1,1],[0,1]].forEach((s,i)=>a.array.set(L.uv(f,...s),i*2))); inEimer(geo,m,g); return f;
}
function quader(x,y,z,b,h,t,m,g,o={}){           // y = Unterkante
  const c=V3(x,y+h/2,z), hs=V3(b/2,h/2,t/2);
  for(const s of(o.seiten||'xXyYzZ')){ const [n,u,v]=ACHSE[s].map(a=>V3(...a)); const U=u.clone().multiply(hs).length()*2, Vl=v.clone().multiply(hs).length()*2, N=Math.abs(n.dot(hs));
    const ob=c.clone().addScaledVector(n,N).addScaledVector(u,-U/2).addScaledVector(v,-Vl/2); flaeche(ob,u.multiplyScalar(U),v.multiplyScalar(Vl),m,g,o.dichte||150,(o.det||'').includes(s),o.mapM||1,o.farbe); }
  if(o.prim!==false) prim('q',[x,y+h/2,z],[b/2,h/2,t/2],o.alb||[.8,.8,.82],g,o);
}
function prim(art,c,h,alb,g,o={}){ return L.prim({art:{q:0,z:1,e:2}[art],c,h,alb,g,ry:o.ry||0,em:o.em,klein:o.klein}); }
const lathe=(p,s=40)=>new THREE.LatheGeometry(p.map(a=>new THREE.Vector2(a[0],a[1])),s);
const zyl=(r,h,s=32,r2)=>new THREE.CylinderGeometry(r2===undefined?r:r2,r,h,s).translate(0,h/2,0);
const box=(b,h,t,sx=1,sy=1,sz=1)=>new THREE.BoxGeometry(b,h,t,sx,sy,sz).translate(0,h/2,0);
/* Quader mit gebrochenen Kanten */
function rbox(b,h,t,r=.006){ const s=new THREE.Shape(), x=b/2-r,z=t/2-r; s.moveTo(-x,-z-r);s.lineTo(x,-z-r);s.absarc(x,-z,r,-Math.PI/2,0);s.lineTo(x+r,z);s.absarc(x,z,r,0,Math.PI/2);s.lineTo(-x,z+r);s.absarc(-x,z,r,Math.PI/2,Math.PI);s.lineTo(-x-r,-z);s.absarc(-x,-z,r,Math.PI,1.5*Math.PI);
  const bv=Math.min(r,h/3,.006); return new THREE.ExtrudeGeometry(s,{depth:h-2*bv,bevelEnabled:true,bevelThickness:bv,bevelSize:bv*.8,bevelOffset:-bv*.8,bevelSegments:1,curveSegments:r<.005?2:4}).rotateX(-Math.PI/2).translate(0,bv,0); }

/* ================================================================ BAU */
const bildMats=[];   // Textur-Flächen (Etiketten, Aufsteller …): Eckpunktlicht + Bild
function bildTeil(geo,textur,g,matrix,o={}){
  geo=geo.clone(); if(matrix) geo.applyMatrix4(matrix); geo=ohneIdx(geo); const a=L.punkte(geo.attributes.position.array.slice(),geo.attributes.normal.array.slice()); geo.setAttribute('aLM',a);
  const m=mitLicht(new THREE.MeshStandardMaterial({map:textur,roughness:o.rauh||.55,envMapIntensity:.5,side:o.beide?THREE.DoubleSide:THREE.FrontSide,alphaTest:o.alpha?.5:0,color:o.farbe||'#fff'}),'p',L); const me=new THREE.Mesh(geo,m); gruppe(g).add(me); return me;
}

/* ---- Flasche 500 ml, Profil aus dem Etiketten-Projekt (mm) */
let standFeld; const HINTEN=new Set(['nativ','zimt','basilikum']);   // Rückenetiketten liegen nur für diese drei vor
const FL={boden:[[0,2.4],[24,1.2],[29.4,0],[32.8,.6],[33.95,3.6]],konus:[[34,4],[37.75,117]],schulter:[[37.82,121],[37.5,126],[36.6,130.5],[34.7,134.5],[31.8,138.5],[27.3,142.3],[21.6,145.3],[18.4,147.6],[17.35,150.5],[17.15,153.5],[16.6,157],[15.35,165],[15.2,170],[14.5,173]],kappe:[[13.9,172],[14.85,172.7],[14.85,206.2],[14.5,206.7],[14.5,207.2],[14.85,207.6],[14.85,217.6],[14,219.3],[12.6,219.6],[0,219.4]]};
const flR=y=>{const p=[...FL.konus,...FL.schulter];for(let i=1;i<p.length;i++)if(p[i][1]>=y){const a=p[i-1],b=p[i];return a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]);}return 15;};
let gFlasche,gKappe,gEtikett;
function flaschenGeo(){
  const kon=[];for(let i=0;i<=2;i++){const y=4+113*i/2;kon.push([34+3.75*i/2,y]);}
  const rund=new THREE.SplineCurve([new THREE.Vector2(37.75,117),...FL.schulter.map(q=>new THREE.Vector2(...q))]).getPoints(44).slice(1).map(q=>[q.x,q.y]);
  gFlasche=lathe([...FL.boden,...kon,...rund].map(p=>[p[0]/1000,p[1]/1000]),30);
  const st=[[0,'#140a02'],[.08,'#24150a'],[.5,'#3d2508'],[.68,'#6a4510'],[.78,'#9c6c1c'],[.88,'#c4923a'],[1,'#d6a64c']].map(s=>[s[0]*170.5/1000,C(s[1])]);
  const p=gFlasche.attributes.position,col=new Float32Array(p.count*3),c=new THREE.Color();
  for(let i=0;i<p.count;i++){const y=p.getY(i);let k=1;while(k<st.length-1&&st[k][0]<y)k++;const t=Math.min(1,Math.max(0,(y-st[k-1][0])/(st[k][0]-st[k-1][0])));c.copy(st[k-1][1]).lerp(st[k][1],t);col.set([c.r,c.g,c.b],i*3);}
  gFlasche.setAttribute('color',new THREE.BufferAttribute(col,3)); gFlasche.computeVertexNormals();
  gKappe=lathe(FL.kappe.map(p=>[p[0]/1000,p[1]/1000]),26);
  // Etikett 80 × 110 mm, 10 mm über Boden
  const pos=[],nor=[],uv=[],idx=[],nu=16,nv=2;
  for(let j=0;j<=nv;j++){const y=10+110*j/nv,r=flR(y)+.35;for(let i=0;i<=nu;i++){const th=(-40+80*i/nu)/r;pos.push(r*Math.sin(th)/1000,y/1000,r*Math.cos(th)/1000);nor.push(Math.sin(th),-.033,Math.cos(th));uv.push(i/nu,j/nv);}}
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,d=a+nu+1;idx.push(a,b,d,b,d+1,d);}
  gEtikett=new THREE.BufferGeometry();gEtikett.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));gEtikett.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));gEtikett.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));gEtikett.setIndex(idx);
}
const etikEimer={};
function etikett(n,m,g,dunkel){ const e=gEtikett.clone().applyMatrix4(m); e.setAttribute('aLM',L.punkte(e.attributes.position.array.slice(),e.attributes.normal.array.slice())); const k=g+'|'+n+(dunkel?'|d':''); (etikEimer[k]=etikEimer[k]||[]).push(e); }
function flasche(sorte,x,y,z,ry,g,hinten,ohnePrim){
  const m=lage(x,y,z,ry); teil(gFlasche,'flasche',null,g,m); teil(gKappe,'satin','#0d0d0f',g,m);
  etikett('oel-'+sorte,m,g,ohnePrim); if(hinten&&HINTEN.has(sorte)) etikett('oelh-'+sorte,lage(x,y,z,ry+Math.PI),g);
  if(!ohnePrim) prim('z',[x,y+.075,z],[.036,.075,0],[.05,.03,.02],g,{klein:true});
}

function flascheM(sorte,m,g,ohnePrim){ teil(gFlasche,'flasche',null,g,m); teil(gKappe,'satin','#0d0d0f',g,m); etikett('oel-'+sorte,m,g,ohnePrim);
  if(!ohnePrim){ const c=V3(0,.075,0).applyMatrix4(m); prim('z',[c.x,c.y,c.z],[.036,.075,0],[.05,.03,.02],g,{klein:true}); } }
/* Spat aus Ecke o und drei Kanten: sechs Lichtfelder, Normalen nach außen */
function spat(o,a,b,c,m,g,dichte,det){
  const ctr=o.clone().addScaledVector(a,.5).addScaledVector(b,.5).addScaledVector(c,.5);
  for(const [p,u,v] of[[o,a,b],[o,b,c],[o,c,a],[o.clone().add(c),a,b],[o.clone().add(a),b,c],[o.clone().add(b),c,a]]){
    const n=u.clone().cross(v), mid=p.clone().addScaledVector(u,.5).addScaledVector(v,.5), raus=n.dot(mid.sub(ctr))>0;
    flaeche(p.clone(),(raus?u:v).clone(),(raus?v:u).clone(),m,g,dichte,det&&n.length()>.05); }
}
/* Lage innerhalb einer gedrehten Gruppe */
const inG=(G,x,y,z,ry=0,rx=0,rz=0,s=1)=>G.clone().multiply(lage(x,y,z,ry,rx,rz,s));
function bau(){
  const S=STAND;
  flaschenGeo();
  /* ---- Wände mit Aluprofilen */
  const wg=.03, hw=S.b/2, ht=S.t/2;
  const wand=(k,o,u)=>{ const v=V3(0,S.wand,0); flaeche(o,u,v,'wand'+k,'wand'+k,84); };
  wand('H',V3(-hw,0,-ht),V3(S.b,0,0)); wand('L',V3(-hw,0,ht),V3(0,0,-S.t)); wand('R',V3(hw,0,-ht),V3(0,0,S.t));
  for(const [k,x,y,b,t] of[['L',-hw-wg/2-.001,0,wg,S.t],['R',hw+wg/2+.001,0,wg,S.t],['H',0,-ht-wg/2-.001,S.b,wg]]) prim('q',[x,S.wand/2,y],[b/2,S.wand/2,t/2],[.82,.82,.84],'wand'+k);
  const pf='#b4b6bc', profil=(x,z,k)=>teil(box(.04,S.wand,.04,1,10,1),'profil'+k,pf,'wand'+k,lage(x,0,z));
  for(let i=0;i<=3;i++) profil(-hw+i+(i===0?.02:i===3?-.02:0),-ht+.012,'H');
  for(const i of[0,4]){ const z=-ht+i+(i===0?.02:-.02); profil(-hw+.012,z,'L'); profil(hw-.012,z,'R'); }
  for(const [s,k] of[[-1,'L'],[1,'R']]) teil(box(.075,S.wand,.012,1,12,1),'profil'+k,pf,'wand'+k,lage(s*(hw+.004),0,ht+.004));
  const schiene=(x,y,z,b,t,k)=>teil(box(b,.03,t,b>t?12:1,1,b>t?1:14),'profil'+k,pf,'wand'+k,lage(x,y,z));
  for(const y of[0,S.wand-.03]){ schiene(0,y,-ht+.01,S.b,.03,'H'); schiene(-hw+.01,y,0,.03,S.t,'L'); schiene(hw-.01,y,0,.03,S.t,'R'); }
  /* ---- Säule: sechseckig, in der Rückwand, bis zur Decke */
  { const s=S.saeule, z0=-ht+.002, zv=-ht+s.tief, H=8; const a=V3(s.x-s.hinten/2,0,z0),b=V3(s.x-s.vorne/2,0,zv),c=V3(s.x+s.vorne/2,0,zv),d=V3(s.x+s.hinten/2,0,z0);
    for(const [p,q] of[[a,b],[b,c],[c,d]]) for(const [y0,y1,dq] of[[0,S.wand,100],[S.wand,H,24]]){ flaeche(p.clone().setY(y0),q.clone().sub(p),V3(0,y1-y0,0),'saeule',y0?'saeule':'basis',dq); }
    { const sh=new THREE.Shape([a,b,c,d].map(v=>new THREE.Vector2(v.x,v.z))); const m=new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(Math.PI/2),new THREE.MeshBasicMaterial({color:'#b9b9c0',side:THREE.DoubleSide})); m.position.y=S.wand+.001; gruppe('basis').add(m); }
    prim('q',[s.x,H/2,-ht+s.tief/2],[s.vorne/2,H/2,s.tief/2],[.7,.7,.72],'basis');
    const hl=Math.hypot(b.x-a.x,b.z-a.z)/2, ang=Math.atan2(b.z-a.z,b.x-a.x); for(const sg of[-1,1]) prim('q',[s.x+sg*(s.vorne/2+(s.hinten-s.vorne)/4-.09),H/2,-ht+s.tief/2-.07],[hl*.93,H/2,.06],[.7,.7,.72],'basis',{ry:sg*ang}); }
  /* ---- Boden: Messeteppich Anthrazit */
  standFeld=flaeche(V3(-hw,B0,ht),V3(S.b,0,0),V3(0,0,-S.t),'teppich','teppich',150,false,.5);
  teil(box(S.b,.009,.022,20,1,1),'metall','#9a9ba2','teppich',lage(0,0,ht+.011));
  /* ---- Stoffwände: Pop-up-Faltdisplay vor Rück- und Seitenwänden */
  popup();
  weinkuehler();
  stele();
  theke();
  tische();
  /* ---- Strahler unter der Blende: schlanke schwarze Spots */
  S.strahler.forEach(s=>{ const p=V3(s.x,s.y,s.z), z=V3(...s.auf), d=z.clone().sub(p).normalize(), q=new THREE.Quaternion().setFromUnitVectors(V3(0,0,1),d);
    if(s.ort.startsWith('Ausleger')){   // Wandfluter: Ausleger auf der Rahmenoberkante, Kopf etwa 35 cm vor dem Stoff
      const yT=B0+POP.h+.012, seitlich=s.ort.includes('links')||s.ort.includes('rechts');
      if(seitlich){ const xw=Math.sign(s.x)*IN, l=Math.abs(xw-s.x); teil(box(l,.016,.016),'satin','#1a1a1d','blende',lage((xw+s.x)/2,yT,s.z)); }
      else { const zw=POP.rueck, l=Math.abs(s.z-zw); teil(box(.016,.016,l),'satin','#1a1a1d','blende',lage(s.x,yT,(zw+s.z)/2)); }
      teil(zyl(.006,yT+.016-s.y,10),'satin','#1a1a1d','blende',lage(s.x,s.y,s.z));
    } else teil(zyl(.006,.07,10),'satin','#1a1a1d','blende',lage(s.x,s.y+.005,s.z)); const m=new THREE.Matrix4().compose(p,q,V3(1,1,1));
    teil(new THREE.CylinderGeometry(.026,.024,.11,24,1).rotateX(Math.PI/2),'satin','#1a1a1d','blende',m); teil(new THREE.CircleGeometry(.018,20).translate(0,0,.0560),'leucht','#ffe6c4','blende',m); });
  /* ---- Stromschacht */
  { const s=S.strom; teil(box(.22,.004,.22),'metall','#c9a8ee','masse',lage(s.x,.011,s.z)); }
}

/* ================================================================ STOFFWÄNDE */
function popup(){
  // SEG-Textilspannrahmen: Stoff innen, Alu-Profil 4 cm oben und an der Stirn, Stöße bündig (2 mm Fuge), nicht hinterleuchtet
  const S=STAND, h=POP.h, yT=B0+h, aus=S.b/2-POP.luft, zb=-S.t/2+POP.luft, zf=POP.vorn, L=zf-zb, xm=(aus+IN)/2, pf='#b4b6bc', pr=POP.profil;
  const ALB=[.05,.026,.14];
  for(const sg of[-1,1]){ const k=sg<0?'L':'R', g='pop'+k, xi=sg*IN;
    if(sg<0) flaeche(V3(xi,B0,zf),V3(0,0,-L),V3(0,h,0),'stoff'+k,g,84,true); else flaeche(V3(xi,B0,zb),V3(0,0,L),V3(0,h,0),'stoff'+k,g,84,true);
    teil(box(POP.tief,.012,L,1,1,24),'profil'+k,pf,g,lage(xm,yT,(zb+zf)/2));                              // Profil oben
    teil(box(POP.tief,h+.012,pr,1,12,1),'profil'+k,pf,g,lage(xm,B0,zf-pr/2));                            // Stirnprofil vorn
    for(let i=1;i<4;i++) teil(box(.0025,h,.004),'fuge'+k,null,g,lage(xi-sg*.0008,B0,zb+L*i/4));         // Rahmenstöße
    teil(box(.0025,h,.004),'fuge'+k,null,g,lage(xi-sg*.0008,B0,POP.rueck+.003));                        // Innenecke zur Rückwand
    prim('q',[xm,h/2,(zb+zf)/2],[POP.tief/2,h/2,L/2],ALB,g);
  }
  { const g='popH', z=POP.rueck; flaeche(V3(-IN,B0,z),V3(2*IN,0,0),V3(0,h,0),'stoffH',g,84,true);
    teil(box(2*IN,.012,POP.tief,24,1,1),'profilH',pf,g,lage(0,yT,z-POP.tief/2));
    for(let i=1;i<3;i++){ const x=-IN+2*IN*i/3; teil(box(.004,h,.0025),'fugeH',null,g,lage(x,B0,z+.0008)); }
    prim('q',[0,h/2,z-POP.tief/2],[POP.tief/2,h/2,IN],ALB,g,{ry:Math.PI/2}); }
}

/* ================================================================ WEINKÜHLER */
const weinGlas=new THREE.MeshPhysicalMaterial({color:'#030204',roughness:.02,metalness:0,transparent:true,opacity:.52,envMapIntensity:3.2,depthWrite:false,specularIntensity:1,clearcoat:1,clearcoatRoughness:.04});
const weinToen=new THREE.MeshBasicMaterial({color:'#000000',transparent:true,opacity:.30,depthWrite:false});   // zweite Tönungslage: zusammen rund 30 % Durchsicht
function weinkuehler(){
  const g='basis', x=0, b=WE.b, t=WE.t, hh=WE.h, y0=B0, kc='#111113', wd=.03, z1=-t/2, z0=t/2, z=0;
  const lw=(...a)=>WGR.clone().multiply(lage(...a));   // gebaut ungedreht um die Mitte, dann an den Platz der Variante
  // Korpus: Rücken, Seiten, Deckel, Sockel mit Lüftungsschlitzen (Schwarz, seidenmatt)
  teil(rbox(b,.035,t,.004),'satin',kc,g,lw(x,y0+hh-.035,z)); teil(box(b,.105,t-.02,6,1,6),'satin',kc,g,lw(x,y0,z-.01));
  for(let i=0;i<9;i++) teil(box(b-.12,.006,.004),'satin','#050506',g,lw(x,y0+.025+i*.008,z0-.021));
  for(const s of[-1,1]) teil(rbox(wd,hh,t,.004),'satin',kc,g,lw(x+s*(b/2-wd/2),y0,z));
  // Innen: warm hinterleuchtete Rückwand, seitliche LED-Leisten, Holzböden aus Eiche
  const ib=b-2*wd, iy0=y0+.12, iy1=y0+hh-.05;
  { const pw=new THREE.PlaneGeometry(ib,iy1-iy0,1,12), P=pw.attributes.position, col=new Float32Array(P.count*3), c=new THREE.Color();
    for(let i=0;i<P.count;i++){ const v=(P.getY(i)+(iy1-iy0)/2)/(iy1-iy0); c.set('#5a3410').lerp(C('#d88a36'),Math.pow(Math.sin(v*Math.PI),1.2)*.95); col.set([c.r,c.g,c.b],i*3); }
    pw.setAttribute('color',new THREE.BufferAttribute(col,3)); teil(pw,'leucht',null,g,lw(x,(iy0+iy1)/2,z1+.031)); }
  // schmaler Lichtrahmen innen, direkt hinter dem Glas (wie bei Premium-Weinklimaschränken)
  { const fz=z0-.012, fr=.005, fx0=ib/2-.004, fy0=y0+.125, fy1=y0+hh-.045;
    for(const s of[-1,1]) teil(box(fr,fy1-fy0,fr,1,8,1),'leucht','#ffc47a',g,lw(x+s*fx0,fy0,fz));
    for(const yy of[fy0,fy1-fr]) teil(box(2*fx0,fr,fr,4,1,1),'leucht','#ffc47a',g,lw(x,yy,fz));
    for(const s of[-1,1]) for(const dz of[.10,.36]) teil(box(.007,fy1-fy0,.010,1,8,1),'leucht','#ffd8a2',g,lw(x+s*(ib/2-.004),fy0,z0-dz)); }   // LED-Leisten 2700 K an beiden Innenseiten
  teil(box(b-.03,.006,.006,6,1,1),'leucht','#ffcf8a',g,lw(x,y0+.103,z0-.006));   // Lichtfuge am Sockel
  const BOD=[[.15,'l'],[.40,'l'],[.65,'l'],[.90,'l'],[1.15,'p'],[1.45,'s']]; let n=0;
  for(const [yb,art] of BOD){ const y=y0+yb;
    teil(rbox(ib-.004,.014,t-.075,.003),'satin','#8a5a32',g,lw(x,y-.014,z-.005)); teil(rbox(ib-.004,.016,.012,.003),'satin','#a8764a',g,lw(x,y-.016,z0-.044));
    teil(box(ib-.012,.004,.004,6,1,1),'leucht','#ffcf8a',g,lw(x,y-.021,z0-.040));   // Lichtkante unter jedem Boden
    if(art==='p'){ // Präsentationsstufe: Flaschen schräg, Hals nach vorn oben, Etikett zum Gast
      for(let j=0;j<4;j++){ const fx=x-ib/2+.07+j*(ib-.14)/3, m=lw(fx,y+.055,z0-.27,0,Math.PI/2-.50); teil(gFlasche,'flasche',null,g,m); teil(gKappe,'satin','#0d0d0f',g,m); }
      teil(rbox(ib-.03,.010,.20,.003),'satin','#8a5a32',g,lw(x,y+.03,z0-.30,0,-.50));
    } else if(art==='l'){ // liegend, Hals nach vorn, leicht versetzt wie im Fine-Dining-Schrank
      for(let j=0;j<6;j++){ const fx=x-ib/2+.046+j*(ib-.092)/5, m=lw(fx,y+.0378,z0-.05-.22+(j%2)*.012,(j-2.5)*.01,Math.PI/2); teil(gFlasche,'flasche',null,g,m); teil(gKappe,'satin','#0d0d0f',g,m); }
    } else {
      for(let j=0;j<5;j++){ const fx=x-ib/2+.055+j*(ib-.11)/4; flascheM(SORTEN[(n++)%10],lw(fx,y,z0-.13-(j%2)*.05,(j-2)*.09),g,1); }
    } }
  // Tür: getöntes Schwarzglas in schmalem Edelstahlrahmen, Stangengriff rechts
  const zt=z0+.004, ry=y0+.11, rh=hh-.15, rr=.016, met='#b4b6bc';
  teil(box(b,rr,.022),'metall',met,g,lw(x,ry,zt)); teil(box(b,rr,.022),'metall',met,g,lw(x,ry+rh-rr,zt)); for(const s of[-1,1]) teil(box(rr,rh,.022),'metall',met,g,lw(x+s*(b/2-rr/2),ry,zt));
  teil(zyl(.0075,.82,16),'metall',met,g,lw(x+b/2-.055,y0+.62,zt+.05)); for(const y of[.66,1.40]) teil(zyl(.005,.04,10),'metall',met,g,lw(x+b/2-.055,y0+y,zt+.011,0,Math.PI/2,0));
  const gl=new THREE.Mesh(new THREE.PlaneGeometry(b-2*rr,rh-2*rr),weinGlas); gl.applyMatrix4(lw(x,ry+rh/2,zt+.006)); gl.renderOrder=2; gruppe(g).add(gl);
  const gt=new THREE.Mesh(gl.geometry.clone(),weinToen); gt.applyMatrix4(lw(x,ry+rh/2,zt+.003)); gt.renderOrder=1; gruppe(g).add(gt);
  prim('q',[WE.x,y0+hh/2,WE.z],[b/2,hh/2,t/2],[.06,.05,.045],g,{em:2,ry:WRY});
}

/* ================================================================ STELE MIT GLASHAUBE: die Signatur */
/* Glas mit Fresnel: senkrecht fast unsichtbar, an flachen Winkeln dichter und heller (wie echtes Glas) */
function fresnel(m,a0,a1,p=3){ m.onBeforeCompile=sh=>{ sh.fragmentShader=sh.fragmentShader.replace('#include <opaque_fragment>','#include <opaque_fragment>\n float frs=pow(1.-clamp(abs(dot(normalize(normal),normalize(vViewPosition))),0.,1.),'+p.toFixed(1)+'); gl_FragColor.a=mix('+a0.toFixed(3)+','+a1.toFixed(3)+',frs); gl_FragColor.rgb+=gl_FragColor.rgb*frs*.6;'); }; m.customProgramCacheKey=()=>'fr'+a0+a1+p; return m; }
const haubeGlas=fresnel(new THREE.MeshPhysicalMaterial({color:'#ffffff',roughness:.015,metalness:0,transparent:true,opacity:.06,envMapIntensity:2.6,depthWrite:false,side:THREE.DoubleSide,specularIntensity:1,ior:1.5}),.03,.20,4);
const haubeDeck=new THREE.MeshPhysicalMaterial({color:'#dff3ee',roughness:.04,transparent:true,opacity:.88,envMapIntensity:2.2,depthWrite:true,emissive:'#5d6f6a',emissiveIntensity:.35});   // Deckkante oben, sichtbar
const haubeKante=new THREE.MeshPhysicalMaterial({color:'#a9cbc2',roughness:.05,transparent:true,opacity:.55,envMapIntensity:1.6,depthWrite:true});
const flaschenGlas=fresnel(new THREE.MeshPhysicalMaterial({color:'#f3f1ec',roughness:.03,transparent:true,opacity:.20,envMapIntensity:2.6,depthWrite:true,specularIntensity:1}),.12,.92,1.8);
/* Öl im Spot: golden im Durchlicht, zum Rand hin tiefer und dunkler (ohne Eckpunktlicht, damit die Fläche ruhig bleibt) */
const oelMat=new THREE.MeshStandardMaterial({color:'#140900',roughness:.10,envMapIntensity:1.0});
oelMat.onBeforeCompile=sh=>{ sh.uniforms.uY0={value:STO}; sh.uniforms.uOH={value:.138};
  sh.vertexShader='varying float vYw;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vYw=(modelMatrix*vec4(transformed,1.)).y;');
  sh.fragmentShader='varying float vYw; uniform float uY0,uOH;\n'+sh.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   vec3 nn=normalize(normal), vv=normalize(vViewPosition); float onv=clamp(dot(nn,vv),0.,1.), ok=pow(onv,1.2), t=clamp((vYw-uY0)/uOH,0.,1.);
   float top=smoothstep(.5,1.,t), bot=1.-smoothstep(0.,.2,t), kern=.5+.5*ok;
   vec3 gold=mix(vec3(.32,.09,.0),vec3(1.,.50,.035),ok);
   vec3 Lv=normalize((viewMatrix*vec4(0.,1.,.73,0.)).xyz); float sp=pow(max(dot(reflect(-vv,nn),Lv),0.),70.);
   totalEmissiveRadiance+=gold*kern*(.70+.90*top+.40*bot)*1.45+vec3(1.,.9,.7)*sp*1.6;`); };
oelMat.customProgramCacheKey=()=>'oel2';
function stele(){
  const g='basis', s=ST, x=s.x, z=s.z, H=STAND.haube, w0=.018, hk=s.h-s.fuge, y1=B0+s.fuge;
  teil(box(s.b-.02,s.fuge,s.b-.02),'satin','#17171a',g,lage(x,B0,z));                                   // Schattenfuge
  // Korpus aus Platten, hinten offen (Ersatzflaschen und Broschüren): Front, zwei Seiten, Deckel, Boden, ein Fach
  const pl=(px,py,pz,b,h,t,o={})=>quader(px,py,pz,b,h,t,'stele',g,{dichte:o.d||200,det:o.det||'',seiten:o.s,alb:[.86,.86,.88]});
  pl(x,y1,z+s.b/2-w0/2,s.b,hk,w0,{d:220,det:'Z'});                                                       // Front
  for(const sg of[-1,1]) pl(x+sg*(s.b/2-w0/2),y1,z-w0/2,w0,hk,s.b-w0,{d:220});                           // Seiten
  pl(x,y1+hk-w0,z-w0/2,s.b-2*w0,w0,s.b-w0,{d:220,det:'Y'});                                             // Deckel
  pl(x,y1,z-w0/2,s.b-2*w0,.08,s.b-w0,{d:140});                                                           // Sockel innen
  pl(x,y1+.46,z-w0/2-.01,s.b-2*w0,w0,s.b-w0-.02,{d:140});                                                // Fach
  // Inhalt: zwei Ersatzflaschen unten, Broschüren auf dem Fach
  for(const [dx,so] of[[-.075,'nativ'],[.075,'zimt']]) flascheM(so,lage(x+dx,y1+.08,z-.03,Math.PI*.95),g,1);
  teil(box(.15,.035,.21),'matt','#f2f1f5',g,lage(x,y1+.46+w0,z-.03)); teil(box(.15,.003,.21),'matt','#3D2667',g,lage(x,y1+.46+w0+.035,z-.03));
  // Glashaube 0,32 × 0,32 × 0,42 aus 6-mm-Glas, Kanten verklebt (sichtbar grünlich), hinten offen
  const y0=STO, d=H.d, w=H.b, hh=H.h, add=(geo,m,ro)=>{ const me=new THREE.Mesh(geo,m); me.renderOrder=ro; gruppe(g).add(me); return me; };
  for(const [px,pz,ry] of[[0,w/2-d/2,0],[w/2-d/2,0,Math.PI/2],[-w/2+d/2,0,Math.PI/2]]){ const m=add(new THREE.BoxGeometry(w-2*d,hh-d,d),haubeGlas,6); m.position.set(x+px,y0+(hh-d)/2,z+pz); m.rotation.y=ry; }
  { const m=add(new THREE.BoxGeometry(w,d,w),haubeGlas,6); m.position.set(x,y0+hh-d/2,z); }
  for(const sx of[-1,1]) for(const sz of[-1,1]){ const m=add(new THREE.BoxGeometry(d,hh,d),haubeKante,7); m.position.set(x+sx*(w/2-d/2),y0+hh/2,z+sz*(w/2-d/2)); }
  for(const [bx,bz,ry] of[[0,1,0],[0,-1,0],[1,0,Math.PI/2],[-1,0,Math.PI/2]]){ const m=add(new THREE.BoxGeometry(w,d*1.6,d*1.6),haubeDeck,7); m.position.set(x+bx*(w/2-d/2),y0+hh-d/2,z+bz*(w/2-d/2)); m.rotation.y=ry; }
  // In der Haube: die SANNIS-Flasche 500 ml (Bio-Leinöl nativ), Etikett zum Gang
  flascheM('nativ',lage(x,y0,z,-.12),g);
}

/* ================================================================ VERKOSTUNGSFLÄCHE UND ABLAGETISCHE */
/* Verkostungsfläche 100 × 40, Höhe 90, Weiß matt: Flasche abstellen, einschenken, Müll im Unterbau hinter einer Klappe */
function theke(){
  const g='basis', T=TH, gedreht=Math.abs(Math.sin(THRY))>.5, wx=gedreht?T.t:T.b, wz=gedreht?T.b:T.t, G=lage0(T.x,0,T.z,THRY), so=.08, pl=.03;
  teil(box(wx-.06,so,wz-.06),'satin','#17171a',g,lage(T.x,B0,T.z));                                                   // Sockel, zurückgesetzt
  quader(T.x,B0+so,T.z,wx,T.h-so-pl,wz,'stele',g,{dichte:160,alb:[.86,.86,.88]});                                  // Korpus
  quader(T.x,B0+T.h-pl,T.z,wx+.012,pl,wz+.012,'stele',g,{dichte:160,det:'Y',alb:[.86,.86,.88]});                   // Platte
  const f=T.t/2+.0012;                                                                                             // Klappe für den Müll: Fuge vorn
  teil(box(T.b-.04,.004,.003),'satin','#2a2a2e',g,inG(G,0,B0+.56,f)); teil(box(.004,.48,.003),'satin','#2a2a2e',g,inG(G,.12,B0+so,f));
  teil(box(.10,.008,.006),'satin','#c9c9ce',g,inG(G,.30,B0+.50,f+.003));                                         // Griffleiste
  // auf der Fläche: zwei Flaschen und sechs Probiergläser
  const yo=B0+T.h;
  flascheM('nativ',inG(G,-.36,yo,-.02,.25),g); flascheM('zimt',inG(G,-.25,yo,.03,-.2),g);
  for(let i=0;i<6;i++){ const m=new THREE.Mesh(zyl(.022,.06,20,.026),trinkglas); m.applyMatrix4(inG(G,.02+(i%3)*.075,yo,(i<3?-.05:.04))); m.renderOrder=3; gruppe(g).add(m); }
}
/* kleine Ablagetische Ø 40, Höhe 58, Weiß matt, für Glas und Probierlöffel */
function tische(){
  const g='basis', w='#f2f1f5';
  for(const t of STAND.tische){ const r=t.d/2;
    teil(zyl(.16,.012,40),'matt',w,g,lage(t.x,B0,t.z)); teil(zyl(.018,t.h-.03,16),'matt',w,g,lage(t.x,B0+.012,t.z)); teil(zyl(r,.022,56),'matt',w,g,lage(t.x,B0+t.h-.022,t.z));
    prim('z',[t.x,B0+t.h-.011,t.z],[r,.011,0],[.84,.84,.86],g); prim('z',[t.x,B0+t.h/2,t.z],[.03,t.h/2,0],[.84,.84,.86],g,{klein:true});
    const m=new THREE.Mesh(zyl(.022,.06,20,.026),trinkglas); m.position.set(t.x+.05,B0+t.h,t.z-.04); m.renderOrder=3; gruppe(g).add(m);
  }
}

/* ================================================================ LOUNGE-HOCKER */
/* Trommel mit weicher Kissenkante und Keder, Samt (Glanz im Streiflicht). Vorbilder: Softline Drum Pouf, Gubi Pacha Ottoman (Pierre Paulin) */
const HFARBE={schwarz:{c:'#141414',s:'#6a6472'},violett:{c:'#3D2667',s:'#b9a0f2'},uv:{c:'#9D44DC',s:'#e6c4ff'},weiss:{c:'#FAFBFF',s:'#ffffff'}};
const hockerMats=[];
function hockerBau(){
  STAND.hocker.forEach((o,i)=>{ const R=o.d/2, h=o.h, x=o.x, z=o.z, g='basis';
    const prof=new THREE.SplineCurve([[R-.006,.014],[R-.001,.03],[R+.004,h*.42],[R+.001,h-.085],[R-.012,h-.035],[R-.045,h-.006],[R*.55,h+.006],[0,h+.012]].map(p=>new THREE.Vector2(...p))).getPoints(40);
    const geo=new THREE.LatheGeometry([new THREE.Vector2(0,.014),...prof],72); geo.computeVertexNormals();
    { const P=geo.attributes.position, N=geo.attributes.normal; for(let k=0;k<P.count;k++) if(Math.hypot(P.getX(k),P.getZ(k))<1e-4) N.setXYZ(k,0,P.getY(k)>h/2?1:-1,0); }   // Pole ohne Stern
    const mm=mitLicht(new THREE.MeshPhysicalMaterial({color:'#fff',roughness:.78,envMapIntensity:.55,sheen:1,sheenRoughness:.42,sheenColor:new THREE.Color('#fff')}),'p',L,{key:'hk'});
    hockerMats.push({m:mm,o});
    const mk=(gg,mat)=>{ gg=gg.clone(); gg.applyMatrix4(lage(x,B0,z)); gg.setAttribute('aLM',L.punkte(gg.attributes.position.array.slice(),gg.attributes.normal.array.slice())); const me=new THREE.Mesh(gg,mat); gruppe(g).add(me); return me; };
    mk(geo,mm);
    mk(new THREE.TorusGeometry(R-.010,.0042,8,96).rotateX(Math.PI/2).translate(0,h-.058,0),mm);       // Keder
    teil(zyl(R-.02,.014,48),'satin','#121214',g,lage(x,B0,z));                                            // Schattenfuge unten
    prim('z',[x,B0+h/2,z],[R,h/2,0],[.22,.2,.24],g);
  });
}
function hockerFarbe(){
  for(const {m,o} of hockerMats){ const f=HFARBE[Z.hocker==='bunt'?o.f:Z.hocker]; m.color.set(f.c); m.sheenColor.set(f.s); m.roughness=o.f==='weiss'&&Z.hocker!=='violett'||Z.hocker==='weiss'?.86:.74; }
}

/* ================================================================ SCREENS */
/* Leuchtflächen für das gebackene Licht: Streifen mit 6 Feldern (Screen 1 vorn/hinten, Seitenscreens vorn/hinten, Weinkühler vorn/hinten) */
const emisC=document.createElement('canvas'); emisC.width=10*24; emisC.height=48; const emisT=new THREE.CanvasTexture(emisC); emisT.colorSpace=THREE.SRGBColorSpace; emisT.generateMipmaps=false; emisT.minFilter=THREE.LinearFilter;
const SCR={};
/* Video für Screen 1: der Logotanz, stumm, Endlosschleife */
const vid=document.createElement('video'); Object.assign(vid,{muted:true,defaultMuted:true,loop:true,playsInline:true,autoplay:!SHOT&&!BACKEN,preload:'auto'}); vid.setAttribute('muted',''); vid.setAttribute('playsinline',''); vid.setAttribute('webkit-playsinline','');
function videoQuelle(p='assets/logotanz.mp4'){
  if(EIN&&EIN[p]){ const s=atob(EIN[p]), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i); return URL.createObjectURL(new Blob([u],{type:'video/mp4'})); }
  return p;
}
/* Seitenscreens links und rechts: dieselbe ruhige Sequenz, rechts eine halbe Tafel später (VERSATZ).
   Tafel 4 ist das Outro aus dem Logotanz; jeder Screen hat seinen eigenen Film, weil sich die Outros überlappen */
const SEITEN={L:{versatz:0},R:{versatz:VERSATZ}};
for(const s of Object.values(SEITEN)){
  s.film=document.createElement('video'); Object.assign(s.film,{muted:true,defaultMuted:true,playsInline:true,preload:'auto',loop:false}); s.film.setAttribute('muted',''); s.film.setAttribute('playsinline','');
  s.c=document.createElement('canvas'); s.c.width=700; s.c.height=900; s.x=s.c.getContext('2d'); s.t=new THREE.CanvasTexture(s.c); s.t.colorSpace=THREE.SRGBColorSpace; s.t.anisotropy=8; s.nr=-2; s.lum=null;
  s.bilder={};
}
function filmFolgt(s,t){ const f=s.film, q=outroZeit(t,RUHIG); if(q===null){ if(!f.paused) f.pause(); if(f.currentTime>.05&&f.readyState>=1) f.currentTime=0; return; }
  if(SEQ_FEST!==null){ if(Math.abs(f.currentTime-q)>.02&&!f.seeking) f.currentTime=q; return; }
  if(f.paused){ f.currentTime=q; const p=f.play(); if(p&&p.catch) p.catch(()=>{}); } else if(Math.abs(f.currentTime-q)>.3) f.currentTime=q; }
const vidT=new THREE.VideoTexture(vid); vidT.colorSpace=THREE.SRGBColorSpace; vidT.minFilter=THREE.LinearFilter; vidT.generateMipmaps=false;
if(STAND.screen1){ const r=(STAND.screen1.b/STAND.screen1.h)/(1080/1920); vidT.repeat.set(r,1); vidT.offset.set((1-r)/2,0); }
/* Variante B: Screen an der Rückwand, hochkant wie alle Screens am SANNIS-Stand (Brand Movie 9:16). Wäre er quer, füllt die Grundfarbe des Films seitlich auf */
const RUECK_QUER=!!(STAND.rueck&&STAND.rueck.b>STAND.rueck.h);
const rueckC=document.createElement('canvas'); rueckC.width=RUECK_QUER?1280:720; rueckC.height=RUECK_QUER?720:1280; const rueckX=rueckC.getContext('2d'), rueckT=new THREE.CanvasTexture(rueckC); rueckT.colorSpace=THREE.SRGBColorSpace; rueckT.anisotropy=8;
const _px1=document.createElement('canvas'); _px1.width=_px1.height=1; const _x1=_px1.getContext('2d',{willReadFrequently:true});
function rueckZeichnen(){ if(!STAND.rueck||vid.readyState<2) return; try{ _x1.drawImage(vid,4,4,40,40,0,0,1,1); const d=_x1.getImageData(0,0,1,1).data; rueckX.fillStyle=`rgb(${d[0]},${d[1]},${d[2]})`; }catch(e){ rueckX.fillStyle='#8a2ad0'; }
  const W=rueckC.width, H=rueckC.height; rueckX.fillRect(0,0,W,H); const w=H*1080/1920; rueckX.drawImage(vid,(W-w)/2,0,w,H); rueckT.needsUpdate=true; }   // 9:16 mittig, volle Höhe
const screenMat=map=>new THREE.MeshBasicMaterial({map,toneMapped:false,fog:false});
function screens(){
  const g='basis', schwarz='#111113';
  /* Variante A, Screen 1: Eingang, Standfuß, schmaler schwarzer Rahmen */
  if(STAND.screen1){ const s=STAND.screen1, w=s.dreh*Math.PI/180, G=lage(s.x,B0,s.z,w), r=s.rand, tt=.035;
    teil(rbox(s.b+2*r,s.h+2*r,tt,.006),'satin',schwarz,g,inG(G,0,s.unten-r,0));
    teil(rbox(.07,s.unten+.10,.045,.01),'satin','#1c1c1f',g,inG(G,0,0,-.04));                      // Stele
    teil(rbox(.48,.014,.34,.01),'satin','#1c1c1f',g,inG(G,0,0,-.03));                              // Fußplatte
    const e=new THREE.Mesh(new THREE.PlaneGeometry(s.b,s.h),screenMat(vidT)); e.applyMatrix4(inG(G,0,s.unten+s.h/2,tt/2+.0008)); gruppe(g).add(e); SCR.s1=e;
    const c=V3(0,s.unten+s.h/2,0).applyMatrix4(G); prim('q',[c.x,c.y,c.z],[s.b/2+r,s.h/2+r,tt/2],[.05,.05,.05],g,{ry:w,em:0});
    SCR.s1G=G; }
  /* Variante B: Screen hochkant an der Rückwand, mittig, Wandhalterung flach */
  if(STAND.rueck){ const s=STAND.rueck, r=s.rand, tt=s.tief, zw=POP.rueck, G=lage(s.x,B0,zw+s.abstand,0);
    teil(box(.40,.30,s.abstand),'satin','#1c1c1f',g,inG(G,0,s.unten+s.h/2-.15,-s.abstand/2));                    // Halterung
    teil(rbox(s.b+2*r,s.h+2*r,tt,.005),'satin',schwarz,g,inG(G,0,s.unten-r,tt/2));
    const e=new THREE.Mesh(new THREE.PlaneGeometry(s.b,s.h),screenMat(rueckT)); e.applyMatrix4(inG(G,0,s.unten+s.h/2,tt+.0008)); gruppe(g).add(e);
    const c=V3(0,s.unten+s.h/2,tt/2).applyMatrix4(G); prim('q',[c.x,c.y,c.z],[s.b/2+r,s.h/2+r,tt/2],[.05,.05,.05],g,{em:0});
    SCR.rG=G; }
  /* Variante A: Seitenscreens an der Stoffwand, schmaler schwarzer Rahmen, flache Wandhalterung */
  if(STAND.seite){ const s=STAND.seite, r=s.rand, tt=s.tief;
  for(const [sg,k] of[[-1,'L'],[1,'R']]){ const xw=sg*IN, g2='pop'+k;
    const ry=-sg*Math.PI/2, xf=xw-sg*.012, G=lage(xf,B0,s.z,ry), y0=s.unten;
    teil(box(.30,.30,.012),'satin','#1c1c1f',g2,inG(G,0,y0+s.h/2-.15,-.006));                    // Halterung
    teil(rbox(s.b+2*r,s.h+2*r,tt,.005),'satin',schwarz,g2,inG(G,0,y0-r,tt/2));
    const e=new THREE.Mesh(new THREE.PlaneGeometry(s.b,s.h),screenMat(SEITEN[k].t)); e.applyMatrix4(inG(G,0,y0+s.h/2,tt+.0008)); gruppe(g2).add(e);
    const c=V3(0,y0+s.h/2,tt/2).applyMatrix4(G); prim('q',[c.x,c.y,c.z],[s.b/2+r,s.h/2+r,tt/2],[.05,.05,.05],g2,{ry,em:1});
    (SCR[k]=SCR[k]||[]).push({G,g:g2});
  } }
}
/* Licht der Screens, das sich bewegt: Schein auf Teppich vor Screen 1 und vor den Seitenscreens, Hof auf dem Stoff. Additiv über dem gebackenen Licht */
const scheinT=(()=>{ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'), d=x.createImageData(128,128);
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){ const u=i/127*2-1, v=j/127; const k=Math.max(0,1-Math.hypot(u*.95,v*1.05)); d.data.set([255,255,255,255*Math.pow(k,1.6)],(j*128+i)*4);} x.putImageData(d,0,0); const t=new THREE.CanvasTexture(c); return t; })();
const hofT=(()=>{ const c=document.createElement('canvas'); c.width=c.height=128; const x=c.getContext('2d'), d=x.createImageData(128,128);
  for(let j=0;j<128;j++)for(let i=0;i<128;i++){ const u=i/127*2-1, v=j/127*2-1; const k=Math.max(0,1-Math.hypot(u,v)); d.data.set([255,255,255,255*Math.pow(k,2.2)],(j*128+i)*4);} x.putImageData(d,0,0); return new THREE.CanvasTexture(c); })();
const schein={};
function scheine(){
  const mk=(b,l,farbe,t=scheinT)=>new THREE.Mesh(new THREE.PlaneGeometry(b,l).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:t,color:farbe,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false,toneMapped:false,fog:false}));
  if(SCR.s1G){ const m=mk(2.0,1.7,'#000'); m.applyMatrix4(inG(SCR.s1G,0,.0075,.04+.85)); m.renderOrder=2; gruppe('unten').add(m); schein.s1=m; }
  if(SCR.rG){ const m=mk(2.2,1.6,'#000'); m.applyMatrix4(inG(SCR.rG,0,.0075,.85)); m.renderOrder=2; gruppe('unten').add(m); schein.s1=m; }
  for(const k of['L','R']){ schein[k]=[]; for(const {G,g} of SCR[k]||[]){
    const f=mk(1.5,1.1,'#000'); f.applyMatrix4(inG(G,0,.0078,.55)); f.renderOrder=2; gruppe(g).add(f); schein[k].push(f);        // Teppich davor
    const h=mk(1.5,1.7,'#000',hofT); h.geometry.rotateX(Math.PI/2); h.applyMatrix4(inG(G,0,STAND.seite.unten+STAND.seite.h/2,-.0105)); h.renderOrder=2; gruppe(g).add(h); schein[k].push(h); } }   // Hof auf dem Stoff
}
const _px4=document.createElement('canvas'); _px4.width=_px4.height=4; const _x4=_px4.getContext('2d',{willReadFrequently:true});
function mittel(q){ try{ _x4.clearRect(0,0,4,4); _x4.drawImage(q,0,0,4,4); const d=_x4.getImageData(0,0,4,4).data; let r=0,g=0,b=0; for(let i=0;i<64;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];} return C('#000').setRGB(r/16/255,g/16/255,b/16/255,THREE.SRGBColorSpace); }catch(e){ return null; } }
/* gebackene Leuchtfelder: Standbild des Logotanzes, Tafel 1 der Sequenz, Weinkühler warm durch das Schwarzglas */
function emisFuellen(still){
  const x=emisC.getContext('2d',{willReadFrequently:true}); x.fillStyle='#000'; x.fillRect(0,0,emisC.width,emisC.height);
  const feld=(s,q)=>{ x.save(); x.beginPath(); x.rect(s*24,0,24,48); x.clip(); x.filter='blur(1.5px)'; if(q) x.drawImage(q,s*24,0,24,48); x.restore(); };
  const S=SEITEN.L; if(still) feld(0,still); seqZeichne(S.x,S.c.width,S.c.height,5,S.bilder,false); feld(2,S.c);
  const gr=x.createLinearGradient(0,0,0,48); gr.addColorStop(0,'#4a3016'); gr.addColorStop(.5,'#8a5a2a'); gr.addColorStop(1,'#3a2410'); x.fillStyle=gr; x.fillRect(4*24,0,24,48); emisLicht();
}
/* Felder 6–9: Leuchtwand (violett durchleuchtet) und Halo hinter dem Kühler, nur im Lichtkonzept */
function emisLicht(){ const x=emisC.getContext('2d',{willReadFrequently:true}); x.fillStyle='#000'; x.fillRect(6*24,0,96,48); emisT.needsUpdate=true; }   // Wände nicht hinterleuchtet, kein Halo
let seqT0=0;
function seqBild(ts){ let neu=false;
  for(const s of Object.values(SEITEN)){ const t=ts-s.versatz; filmFolgt(s,t); const q=seqZustand(t,RUHIG); if(!seqBewegt(t,RUHIG)&&q.nr===s.nr&&s.nr!==-2) continue;
    s.nr=q.nr; seqZeichne(s.x,s.c.width,s.c.height,t,s.bilder,RUHIG); s.t.needsUpdate=true; const m=mittel(s.c); if(m) s.lum=m; neu=true; }
  return neu;
}
let vidFarbe=C('#3D2667'), vidTakt=0;
function scheinNeu(){
  if(schein.s1){ const m=vid.readyState>=2?mittel(vid):null; if(m) vidFarbe.lerp(m,.55); schein.s1.material.color.copy(vidFarbe).multiplyScalar(.62); }
  for(const k of['L','R']){ const l=SEITEN[k].lum; if(!l||!schein[k]) continue; schein[k].forEach((m,i)=>m.material.color.copy(l).multiplyScalar(i%2?.20:.34)); }
}

/* ================================================================ FIGUREN */
const _yAch=V3(0,1,0);
async function figuren(){
  let idx,bin; if(EIN){ idx=JSON.parse(EIN['daten/figuren.json']); const s=atob(EIN['daten/figuren.bin']), u=new Uint8Array(s.length); for(let i=0;i<s.length;i++) u[i]=s.charCodeAt(i); bin=u.buffer; }
  else [idx,bin]=await Promise.all([fetch('daten/figuren.json').then(r=>r.json()),fetch('daten/figuren.bin').then(r=>r.arrayBuffer())]);
  const F={haut:['stoff','#e3c2aa'],anzug:['stoff','#3d3c43'],revers:['stoff','#4c4b52'],shirt:['stoff','#523f7c'],hose:['stoff','#3a3940'],schuh:['satin','#f1f0f3'],sohle:['satin','#f7f7f9'],haar:['stoff','#6b594b'],schal:['stoff','#56437f'],tasche:['stoff','#777']};
  for(const [n,p] of Object.entries(STAND.menschen)){
    const f=idx[n]; if(!f) continue; const y0=Math.abs(p.x)<1.5&&p.z<2?B0:0, w=p.dreh*Math.PI/180, m=lage(p.x,y0,p.z,w);
    for(const [t,d] of Object.entries(f.teile)){
      const g=new THREE.BufferGeometry(), P=new Float32Array(d.nv*3), src=new Int16Array(bin,d.p,d.nv*3), ns=new Int8Array(bin,d.n,d.nv*3), N=new Float32Array(d.nv*3), ao=new Uint8Array(bin,d.a,d.nv); for(let i=0;i<d.nv*3;i++){P[i]=src[i]/15000;N[i]=ns[i]/127;}
      g.setAttribute('position',new THREE.BufferAttribute(P,3)); g.setAttribute('normal',new THREE.BufferAttribute(N,3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(new Uint16Array(bin,d.i,d.ni)),1));
      const c=C(n==='marco'&&t==='haar'?'#54463c':F[t][1]), K=new Float32Array(d.nv*3); for(let i=0;i<d.nv;i++){ const a=ao[i]/255, k=.45+.55*a; K.set([c.r*k,c.g*k,c.b*k],i*3); } g.setAttribute('color',new THREE.BufferAttribute(K,3));
      g.applyMatrix4(m); if(p.gr==='besucher') g.deleteAttribute('color'); g.setAttribute('aLM',L.punkte(g.attributes.position.array.slice(),g.attributes.normal.array.slice())); inEimer(g,p.gr==='besucher'?'gast':F[t][0],p.gr);
    }
    const H=f.H, cx=Math.cos(w), sx=Math.sin(w), W=(lx,lz)=>[p.x+lx*cx+lz*sx,p.z-lx*sx+lz*cx], al=p.gr==='besucher'?[.45,.45,.46]:[.03,.03,.035];
    if(f.sitz){   // Ersatzkörper sitzend: Rumpf, Oberschenkel, Unterschenkel
      const r=W(0,-.02); prim('e',[r[0],B0+.86,r[1]],[.19,.30,.15],al,p.gr,{ry:w});
      const o=W(0,.22); prim('q',[o[0],B0+.52,o[1]],[.17,.07,.22],al,p.gr,{ry:w});
      for(const s of[-1,1]){ const u=W(s*.11,.42); prim('z',[u[0],B0+.27,u[1]],[.06,.26,0],al,p.gr); }
    } else {
      for(const s of[-1,1]) prim('z',[p.x+s*.115*cx,.44,p.z-s*.115*sx],[.07,.44,0],al,p.gr);
      prim('e',[p.x,H*.70,p.z],[.20,H*.27,.17],al,p.gr);
    }
    if(f.griff){   // Team am Weinkühler: zeigt eine Flasche Nativ, fast aufrecht in der rechten Hand
      const k=f.griff, dirL=V3(.06,1,.22).normalize(), q=new THREE.Quaternion().setFromUnitVectors(_yAch,dirL), R=new THREE.Matrix4().makeRotationY(w).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
      const gw=V3(...k).applyMatrix4(m), dW=dirL.clone().applyAxisAngle(_yAch,w), basis=gw.clone().addScaledVector(dW,-.075), M=new THREE.Matrix4().setPosition(basis).multiply(R);
      teil(gFlasche,'flasche',null,'team',M); teil(gKappe,'satin','#0d0d0f','team',M); etikett('oel-nativ',M,'team');
      prim('z',[gw.x,gw.y+.03,gw.z],[.035,.08,0],[.05,.03,.02],'team',{klein:true});
    }
  }
}

/* ================================================================ HALLE */
function halle(){
  const g='halle', sb=(x,y,z,b,h,t,f,m='matt')=>{ teil(box(b,h,t,Math.min(8,Math.max(1,Math.round(b/.5))),Math.min(6,Math.max(1,Math.round(h/.5))),Math.min(8,Math.max(1,Math.round(t/.5)))),m,f,g,lage(x,y,z)); };
  const nq=(x,y,z,b,h,t,f,o={})=>quader(x,y,z,b,h,t,'nachbar',g,{dichte:(o.d||46)*.55,farbe:f,alb:lin(f).map(v=>v*.9),seiten:o.s,prim:o.prim});
  let sd0=11; const r0=()=>(sd0=(sd0*16807)%2147483647)/2147483647;
  // Regal mit Ware: ruhige Reihen kleiner Packungen
  const ware=(x,z,b,pal)=>{ nq(x,0,z,b,.08,.36,'#e6e5e8',{prim:false,s:'xXYZ'}); nq(x,.08,z-.165,b,1.95,.03,'#e6e5e8',{s:'ZY',prim:false}); for(const s of[-1,1]) nq(x+s*(b/2-.012),.08,z,.024,1.95,.36,'#e6e5e8',{prim:false,s:'xXZ'}); [.45,.85,1.25,1.65,2.0].forEach((y,k)=>{ nq(x,y,z,b-.05,.024,.34,'#e6e5e8',{prim:false,s:'YyZ'}); if(k<4){ let px=x-b/2+.07; const f=pal[k%pal.length]; while(px<x+b/2-.08){ const w=.085+.03*(k%2), hh=.17+.05*((k*7)%3); teil(box(w,hh,.12,1,2,1),'matt',C(f).offsetHSL(0,0,(r0()-.5)*.05),g,lage(px+w/2,y+.024,z+.04)); px+=w+.012; } } }); prim('q',[x,1,z-.19],[b/2,1,.008],[.7,.7,.7],g); };
  const koje=(s,o)=>{ // s = −1 links, +1 rechts, 4 × 4 m, zum Gang und außen offen
    const x0=s<0?-5.5:1.545, x1=s<0?-1.545:5.5, x=(x0+x1)/2, b=x1-x0, xi=s<0?x1:x0;
    flaeche(V3(x0,.004,2),V3(b,0,0),V3(0,0,-4),'nachbar',g,26,false,1,o.teppich); nq(x,0,-1.98,b,2.5,.04,'#ebeaed',{d:60,s:'ZY'}); flaeche(V3(xi,0,s<0?-2:2),V3(0,0,s<0?4:-4),V3(0,2.5,0),'nachbar',g,30,false,1,'#ebeaed');
    nq(x,2.2,1.975,b,.30,.08,o.blende,{d:60}); for(const X of[x0+.03,x1-.03]) nq(X,0,1.97,.06,2.5,.06,'#d7d7dc',{d:60,prim:false});
    nq(x+s*.55,.45,-1.94,2.1,1.75,.03,o.tafel,{d:50,prim:false}); nq(x+s*.55,.45,-1.92,2.1,.42,.012,o.tafel2,{d:40,prim:false,s:'ZY'});
    ware(xi+s*.75,-1.72,1.2,o.ware); nq(x+s*.6,0,1.35,1.5,1.0,.5,'#efeef1',{d:70}); nq(x+s*.6,.12,1.61,1.36,.76,.012,o.blende,{d:60,prim:false,s:'ZxXY'}); nq(x+s*.6,1.0,1.35,1.56,.035,.56,'#f4f3f5',{d:70,prim:false});
    for(let i=0;i<5;i++) teil(box(.09,.2,.07,1,2,1),'matt',o.ware[i%o.ware.length],g,lage(x+s*.6-.5+i*.17,1.035,1.35,.2));
  };
  koje(-1,{teppich:'#8b8c8e',blende:'#b9c4bb',tafel:'#cfd6cb',tafel2:'#86a88b',ware:['#7d9a6b','#d6c27a','#b7c4a0','#8a6f4d']});
  koje(1,{teppich:'#8d8b8a',blende:'#d8c8bb',tafel:'#e2d6c6',tafel2:'#d19a70',ware:['#c8743f','#b84a3a','#e0b862','#8d5a3c']});
  // hinter der Rückwand: Pavillon mit hoher Blende
  sb(0,2.5,-5.2,11,.9,.3,'#6c6b72');
  // gegenüber
  const gg='gegenueber'; const sg=(x,y,z,b,h,t,f)=>teil(box(b,h,t,Math.min(10,Math.max(1,Math.round(b/.6))),Math.max(1,Math.round(h/.6)),Math.max(1,Math.round(t/.6))),'matt',f,gg,lage(x,y,z));
  sg(-1,2.6,5.05,9,.6,.08,'#b9b4aa'); sg(-1,2.86,5.0,9,.06,.02,'#d19a70'); for(const x of[-5.4,-2.5,.5,3.4]) sg(x,0,5.1,.12,2.6,.12,'#d8d4cc'); sg(-1,.001,7,9,.006,4,'#5c4a3a'); sg(-1,0,8.6,9,2.6,.06,'#d9d5cf'); [[-4.4,'#b59a82'],[-2.2,'#cbbd9c'],[.1,'#a3b09a'],[2.3,'#c0937f']].forEach(([x,f])=>{ sg(x,.6,8.54,1.7,1.7,.03,f); sg(x,0,5.9,1.1,1.0,.5,'#e3ded6'); });
  // Reihen in der Tiefe
  const pal=['#86918a','#98897f','#858b96','#9a9282','#8d8387','#7f888c','#9c948b']; let sd=3; const rn=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(const [z0,ri] of[[0,1],[7,-1],[-9,1],[14,-1]]) for(const s of[-1,1]) for(let i=0;i<4;i++){ const x=s*(8+i*4.6)+(rn()-.5), f=pal[Math.floor(rn()*7)], h=2.5+rn()*.9; sb(x,0,z0-ri*2,4.1,2.5,.06,'#cfcdd2'); sb(x,h-.4,z0+ri*2,4.1,.5,.06,f); sb(x+(rn()-.5)*2,.5,z0-ri*1.9,1.4,1.6,.04,pal[Math.floor(rn()*7)]); sb(x+(rn()-.5)*2,0,z0+ri*1.4,1.3,1.0,.5,'#d5d3d6'); sb(x-2.05,0,z0,.06,2.5,4,'#c6c4ca'); }
  // Decke: dunkel, Lichtbänder, Träger
  const dk=new THREE.Mesh(new THREE.PlaneGeometry(90,70),new THREE.MeshBasicMaterial({color:'#121216'})); dk.rotation.x=Math.PI/2; dk.position.y=8.2; gruppe('decke').add(dk);
  const bd=[],tr=[]; for(let i=-4;i<=4;i++){ for(let j=-5;j<=4;j++) bd.push(box(.16,.06,3.4).translate(i*4.4+.6,7.5,j*5)); tr.push(box(.22,.5,70).translate(i*4.4-1.6,7.6,0)); } for(let j=-4;j<=4;j++) tr.push(box(80,.3,.16).translate(0,7.75,j*7));
  gruppe('decke').add(new THREE.Mesh(mergeGeometries(bd),new THREE.MeshBasicMaterial({color:new THREE.Color(2.3,2.35,2.45)})),new THREE.Mesh(mergeGeometries(tr),new THREE.MeshBasicMaterial({color:'#26262c'})));
}
/* ---- Hallenboden: dunkel, glatt, spiegelt */
let boden,spiegel,bodenFeld;
function hallenboden(t){
  const X0=-6,X1=6,Z0=-3,Z1=7; bodenFeld=L.feld(V3(X0,0,Z1),V3(X1-X0,0,0),V3(0,0,Z0-Z1),44);
  spiegel={rt:new THREE.WebGLRenderTarget(16,16,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,samples:0}),cam:new THREE.PerspectiveCamera(),m:new THREE.Matrix4()};
  const u={uLM:L.anz,uSp:{value:spiegel.rt.texture},uM:{value:spiegel.m},uT:{value:t},uR:{value:new THREE.Vector4()},uRS:{value:new THREE.Vector4()},uFrei:{value:0},uF:{value:new THREE.Vector4(X0,Z0,X1-X0,Z1-Z0)},uNebel:{value:new THREE.Color()},uNah:{value:new THREE.Vector2(9,30)},uPx:{value:new THREE.Vector2()},uAlb:{value:.105},uHell:{value:0},uGrund:{value:new THREE.Color()}};
  const m=new THREE.ShaderMaterial({uniforms:u,vertexShader:`uniform mat4 uM; varying vec3 vW; varying vec4 vS; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vS=uM*w; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader:`uniform highp sampler2D uLM; uniform sampler2D uSp,uT; uniform vec4 uR,uRS,uF; uniform float uFrei; uniform vec3 uNebel,uGrund; uniform vec2 uNah,uPx; uniform float uAlb,uHell; varying vec3 vW; varying vec4 vS;
    void main(){ vec2 q=clamp((vec2(vW.x,uF.y+uF.w-vW.z)-vec2(uF.x,uF.y))/uF.zw,0.,1.); q.y=clamp((uF.y+uF.w-vW.z)/uF.w,0.,1.);
      vec3 gi=texture2D(uLM,uR.xy+q*uR.zw).rgb; if(uFrei>.5&&abs(vW.x)<1.5&&abs(vW.z)<2.) gi=mix(gi,texture2D(uLM,uRS.xy+vec2((vW.x+1.5)/3.,(2.-vW.z)/4.)*uRS.zw).rgb,1.-smoothstep(1.7,2.,vW.z)); vec3 n1=texture2D(uT,vW.xz*.21).rgb, n2=texture2D(uT,vW.zx*.83+.37).rgb; float hell=mix(.62+.5*n1.r+.34*(n2.r-.5),.9,uHell);
      vec3 v=normalize(cameraPosition-vW); float nv=clamp(v.y,0.,1.); float d=length(cameraPosition-vW);
      float gl=mix(clamp(.35+.95*n1.g*(.75+.5*n2.g),0.,1.4),.8,uHell); float F=(.075+.80*pow(1.-nv,3.6))*gl;
      vec2 s=vS.xy/vS.w; s+=(n2.rg-.5)*.006; float rau=mix(1.7,.6,pow(1.-nv,2.)); float w=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; vec3 r=vec3(0.);
      for(int i=0;i<10;i++){ float k=float(i); float a=w+k*2.39996; float rd=sqrt((k+.5)/10.); vec2 o=vec2(cos(a),sin(a)*2.2)*rd*uPx*rau*2.2; r+=min(textureLod(uSp,s+o,rau).rgb,vec3(3.)); } r/=10.;
      vec3 c=uAlb*hell*gi*vec3(.98,.98,1.02)+r*F; float nb=smoothstep(uNah.x,uNah.y,d); c=mix(c,uNebel,nb);
      float aus=smoothstep(3.6,9.5,length(vW.xz*vec2(1.,.9)-vec2(0.,.6)));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      gl_FragColor.rgb=mix(gl_FragColor.rgb,uGrund,uHell*aus);
    }`});
  boden=new THREE.Mesh(new THREE.PlaneGeometry(90,70).rotateX(-Math.PI/2),m); boden.position.y=-.001; scene.add(boden);
  offen.push(()=>{ const a=L.uv(bodenFeld,0,0), b=L.uv(bodenFeld,1,1); u.uR.value.set(a[0],a[1],b[0]-a[0],b[1]-a[1]); const c=L.uv(standFeld,0,0), d=L.uv(standFeld,1,1); u.uRS.value.set(c[0],c[1],d[0]-c[0],d[1]-c[1]); });
}
const _rot=new THREE.Matrix4(), _n=V3(0,1,0), _ziel=V3(0,0,0), _look=V3(0,0,-1), _up=V3(0,0,0);
function spiegeln(){
  if(camera.position.y<0||!boden.visible) return; const c=spiegel.cam; _rot.extractRotation(camera.matrixWorld); _look.set(0,0,-1).applyMatrix4(_rot).add(camera.position); c.position.copy(camera.position).setY(-camera.position.y); c.up.set(0,1,0).applyMatrix4(_rot).reflect(_n); _ziel.copy(_look).setY(-_look.y); c.lookAt(_ziel); c.near=camera.near; c.far=camera.far; c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse); c.updateMatrixWorld();
  spiegel.m.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
  boden.visible=false; const bg=scene.background, vt=gruppen.unten; if(vt) vt.visible=false; const rt=renderer.getRenderTarget(); renderer.setRenderTarget(spiegel.rt); renderer.clear(); renderer.render(scene,c); renderer.setRenderTarget(rt); boden.visible=true; scene.background=bg;
}


/* ================================================================ MASSE & STROM */
const marken=[];
/* Grundflächen aller Möbel: Rechtecke (Weinkühler, Theke, Stele, Screen-Fuß) und Kreise (Hocker, Tische). Daraus die kleinsten Abstände */
const FLAECHEN=(()=>{ const S=STAND, l=[], gw=a=>Math.abs(Math.sin(a))>.5;
  l.push({n:'Weinkühler',r:[WE.x,WE.z,gw(WRY)?WE.t:WE.b,gw(WRY)?WE.b:WE.t]});
  l.push({n:'Verkostung',r:[TH.x,TH.z,gw(THRY)?TH.t:TH.b,gw(THRY)?TH.b:TH.t]});
  l.push({n:'Stele',r:[ST.x,ST.z,ST.b,ST.b]});
  S.hocker.forEach((o,i)=>l.push({n:'Hocker '+(i+1),k:[o.x,o.z,o.d/2]})); S.tische.forEach((o,i)=>l.push({n:'Tisch '+(i+1),k:[o.x,o.z,o.d/2]}));
  return l; })();
function abstand(a,b){   // kleinster Abstand zweier Grundflächen (Kreis/Rechteck), negativ = Durchdringung
  const R=f=>f.r?{x0:f.r[0]-f.r[2]/2,x1:f.r[0]+f.r[2]/2,z0:f.r[1]-f.r[3]/2,z1:f.r[1]+f.r[3]/2}:null;
  if(a.k&&b.k) return Math.hypot(a.k[0]-b.k[0],a.k[1]-b.k[1])-a.k[2]-b.k[2];
  if(a.r&&b.r){ const p=R(a),q=R(b), dx=Math.max(p.x0-q.x1,q.x0-p.x1), dz=Math.max(p.z0-q.z1,q.z0-p.z1); return dx>0&&dz>0?Math.hypot(dx,dz):Math.max(dx,dz); }
  const k=a.k?a:b, r=R(a.r?a:b), dx=Math.max(r.x0-k.k[0],0,k.k[0]-r.x1), dz=Math.max(r.z0-k.k[1],0,k.k[1]-r.z1); return Math.hypot(dx,dz)-k.k[2];
}
const AUFSTELLUNG=(()=>{ const S=STAND, paare=[]; let wand=9, wer='';
  FLAECHEN.forEach((a,i)=>FLAECHEN.forEach((b,j)=>{ if(j>i) paare.push([a.n,b.n,+abstand(a,b).toFixed(3)]); }));
  for(const f of FLAECHEN){ const [x0,x1,z0]=f.k?[f.k[0]-f.k[2],f.k[0]+f.k[2],f.k[1]-f.k[2]]:[f.r[0]-f.r[2]/2,f.r[0]+f.r[2]/2,f.r[1]-f.r[3]/2]; const w=Math.min(x0+IN,IN-x1,z0-POP.rueck); if(w<wand){ wand=w; wer=f.n; } }
  paare.sort((a,b)=>a[2]-b[2]);
  return { variante:VARIANTE, gangLinks:(ST.x-ST.b/2)+IN, gangRechts:IN-(ST.x+ST.b/2), steleGang:S.t/2-STZ1, innenBreite:2*IN, innenTiefe:S.t/2-POP.rueck, kleinstePaare:paare.slice(0,6), wand:[wer,+wand.toFixed(3)] }; })();
function masse(){
  // Technische Maßketten in cm: feine weiße Linien mit Endstrichen, Zahlen in der Style-Guide-Schrift, Weiß auf Dunkel
  const g=gruppe('masse'), lm=new THREE.MeshBasicMaterial({color:'#ffffff',toneMapped:false,depthTest:false,transparent:true,opacity:.95}), sm=new THREE.MeshBasicMaterial({color:'#E9B824',toneMapped:false,depthTest:false,transparent:true});
  const linie=(a,b,m=lm,w=.006)=>{ const A=V3(...a),B=V3(...b),d=B.clone().sub(A),l=d.length(); const e=new THREE.Mesh(new THREE.BoxGeometry(w,w,l),m); e.position.copy(A).add(B).multiplyScalar(.5); e.lookAt(B); e.renderOrder=9; g.add(e); };
  const marke=(p,text,o={})=>{ const e=document.createElement('span'); e.className='mass'+(o.strom?' strom':'')+(o.klein?' klein':''); e.textContent=text; document.getElementById('masse').append(e); marken.push({p,e}); };
  const mass=(a,b,text,o={})=>{ linie(a,b); const A=V3(...a),B=V3(...b),d=B.clone().sub(A).normalize(), q=Math.abs(d.y)>.5?V3(1,0,0):V3(0,1,0).cross(d); for(const p of[A,B]) linie(p.clone().addScaledVector(q,-.045).toArray(),p.clone().addScaledVector(q,.045).toArray()); marke(A.clone().add(B).multiplyScalar(.5).add(V3(...(o.ab||[0,0,0]))),text,o); };
  const kette=(achse,fest,pkte,texte)=>{ for(let i=1;i<pkte.length;i++){ const a=achse==='x'?[pkte[i-1],.02,fest]:[fest,.02,pkte[i-1]], b=achse==='x'?[pkte[i],.02,fest]:[fest,.02,pkte[i]]; if(texte[i-1]!==null) mass(a,b,texte[i-1]); } };
  const cm=v=>String(Math.round(v*200+1e-6)/2).replace(".",","), S=STAND, A=AUFSTELLUNG, aus=S.b/2-POP.luft, y=.02, RW=POP.rueck;
  // Raum: außen 300 × 400, innen Breite, Wandstärke, Tiefe ab Rückwand bis Gangkante, Wandhöhe
  mass([-S.b/2,y,2.42],[S.b/2,y,2.42],'Stand 300');
  kette('x',2.20,[-aus,-IN,IN,aus],[cm(POP.tief),'innen '+cm(2*IN),cm(POP.tief)]);
  mass([-1.66,y,-S.t/2],[-1.66,y,S.t/2],'400');
  kette('z',1.62,[-S.t/2,RW-POP.tief,RW,S.t/2],[cm(RW-POP.tief+S.t/2),cm(POP.tief),'innen '+cm(S.t/2-RW)]);
  mass([-IN+.06,0,1.74],[-IN+.06,POP.h,1.74],'Wand '+cm(POP.h));
  // Stele, Haube, Abstand zur Gangkante, Gang links und rechts der Stele
  marke(V3(ST.x,STO+.30,ST.z+.33),`Stele ${cm(ST.b)} × ${cm(ST.b)} × ${cm(S.stele.h)} · Haube ${cm(S.haube.b)} × ${cm(S.haube.b)} × ${cm(S.haube.h)} · hinten offen`);
  mass([ST.x,y,STZ1],[ST.x,y,S.t/2],cm(A.steleGang),{ab:[.10,0,0]});
  mass([-IN,y,ST.z],[ST.x-ST.b/2,y,ST.z],'Gang '+cm(A.gangLinks)); mass([ST.x+ST.b/2,y,ST.z],[IN,y,ST.z],'Gang '+cm(A.gangRechts));
  // Weinkühler und Verkostungsfläche
  const f=n=>FLAECHEN.find(q=>q.n===n), wk=f('Weinkühler'), th=f('Verkostung');
  marke(V3(WE.x,B0+WE.h+.10,WE.z+(VARIANTE==='v3'?.55:0)),`Weinkühler ${cm(WE.b)} × ${cm(WE.t)} × ${cm(WE.h)} (Richtmaß)`);
  marke(V3(TH.x,B0+TH.h+.12,TH.z),`Verkostung ${cm(TH.b)} × ${cm(TH.t)} · H ${cm(TH.h)}`);
  if(VARIANTE==='v3'){ mass([ST.x,y,wk.r[1]+wk.r[3]/2],[ST.x,y,STZ0],cm(STZ0-(wk.r[1]+wk.r[3]/2)),{ab:[.10,0,0]}); }
  else { const x0=th.r[0]+th.r[2]/2, h3=S.hocker[2]; mass([x0,y,h3.z],[h3.x-h3.d/2,y,h3.z],'Gang '+cm(h3.x-h3.d/2-x0)); }
  // Hocker und Tische
  for(const o of S.hocker) marke(V3(o.x,o.h+.03,o.z),`Hocker Ø ${cm(o.d)} · H ${cm(o.h)}`,{klein:1});
  for(const o of S.tische) marke(V3(o.x,o.h+.03,o.z+(VARIANTE==='v3b'?.25:0)),`Tisch Ø ${cm(o.d)} · H ${cm(o.h)}`,{klein:1});
  // Screens
  if(S.screen1){ const s=S.screen1; marke(V3(s.x+.05,B0+s.unten+s.h+.12,s.z),`Screen 1 · Bild ${cm(s.b)} × ${cm(s.h)} · UK ${cm(s.unten)} · Genehmigung offen`); }
  if(S.seite){ const s=S.seite; for(const sg of[-1,1]) marke(V3(sg*(IN-.52),B0+s.unten+s.h+.12,s.z+.42),`Screen ${sg<0?'L':'R'} · Bild ${cm(s.b)} × ${cm(s.h)} · UK ${cm(s.unten)}`); }
  if(S.rueck){ const s=S.rueck; marke(V3(s.x,B0+s.unten+s.h+.12,RW+.10),`Screen ${s.zoll}″ hochkant · Bild ${cm(s.b)} × ${cm(s.h)} · UK ${cm(s.unten)}`); }
  marke(V3(0,.05,2.62),'Maße in cm',{klein:1});
  // Strom: gestrichelt vom Bodenanschluss der Halle zu jeder Steckdose (unter dem Teppich bzw. im Rahmen)
  const E=S.strom, strich=(pts)=>{ for(let i=1;i<pts.length;i++){ const P=V3(pts[i-1][0],.022,pts[i-1][1]),Bq=V3(pts[i][0],.022,pts[i][1]),l=P.distanceTo(Bq),n=Math.max(1,Math.round(l/.11)); for(let j=0;j<n;j++){ const p=P.clone().lerp(Bq,j/n), q=P.clone().lerp(Bq,(j+.55)/n); linie(p.toArray(),q.toArray(),sm,.011); } } };
  for(const d of VA.steckdosen){ const xr=Math.max(-IN+.03,Math.min(IN-.03,d.x)), zr=Math.max(RW+.03,Math.min(1.97,d.z)); strich([[E.x,E.z],[E.x,zr],[xr,zr]]); marke(V3(xr,.06,zr>1.8?zr-.17:zr),'Strom '+d.name,{strom:1,klein:1}); }
  marke(V3(E.x+.27,.05,E.z-.13),'Anschluss Halle',{strom:1});
}
const komma=v=>(Math.round(v*100+1e-6)/100).toFixed(2).replace('.',',')+' m';

/* ================================================================ SCHALTER */
const SICHT={team:()=>Z.menschen!=='aus',besucher:()=>Z.menschen==='alle',blende:()=>Z.blende,halle:()=>Z.halle,decke:()=>Z.halle,gegenueber:()=>Z.halle,masse:()=>Z.masse,halo:()=>Z.licht==='konzept'&&Z.wand==='violett',teppich:()=>Z.boden==='violett',popL:()=>Z.wand==='violett',popR:()=>Z.wand==='violett',popH:()=>Z.wand==='violett',messeL:()=>Z.wand==='weiss',messeR:()=>Z.wand==='weiss'};
const sichtbar=g=>SICHT[g]?SICHT[g]():true;
let lichtAn=false;
function neuesLicht(){
  if(!lichtAn) return; const U=L.U; U.uNSp.value=STAND.strahler.length; STAND.strahler.forEach((s,i)=>{ U.uSpotP.value[i].set(s.x,s.y-.04,s.z-.03); U.uSpotD.value[i].set(...s.auf).sub(U.uSpotP.value[i]).normalize(); U.uSpotC.value[i].set(...s.c).multiplyScalar(.1); U.uSpotK.value[i].set(...s.k); }); U.uEmis.value=emisT; U.uLeucht.value=1.55; U.uGang.value.setScalar(Z.halle?.85:.6); if(Z.boden==='ohne') U.uTeppich.value.set(.10,.10,.105); else { const c=C(TEPPICH_RUECK); U.uTeppich.value.set(c.r,c.g,c.b); }
  if(Z.halle){ const g=Z.licht==='konzept'?.32:1; U.uHimmel.value.set(.40*g,.40*g,.425*g); U.uHorizont.value.set(.15*g,.15*g,.16*g); }   // gedämpfte Halle: Galerie-Stimmung, die Akzente tragen else { U.uHimmel.value.set(.95,.955,.98); U.uHorizont.value.set(.45,.45,.47); }
  L.neu(p=>sichtbar(p.g)); dreck();
}
const HELL=C('#FAFBFF'), DUNKEL=C('#16161b');
function anwenden(erst){
  for(const [n,g] of Object.entries(gruppen)) g.visible=sichtbar(n);
  scene.background=Z.halle?DUNKEL:HELL; scene.fog=Z.halle?new THREE.Fog(DUNKEL,10,34):null; const u=boden.material.uniforms; u.uFrei.value=Z.boden==='ohne'?1:0; u.uNebel.value.copy(DUNKEL); u.uHell.value=Z.halle?0:1; u.uGrund.value.copy(HELL).convertLinearToSRGB(); u.uAlb.value=Z.halle?.075:.42; u.uNah.value.set(Z.halle?9:60,Z.halle?32:90);
  scene.environment=UMG[Z.boden]; scene.environmentIntensity=Z.halle?.9:1.1;
  document.body.classList.toggle('hell',!Z.halle); document.getElementById('masse').hidden=!Z.masse; document.getElementById('hinweis').hidden=Z.boden!=='ohne';
  for(const b of document.querySelectorAll('[data-k]')){ const k=b.dataset.k, v=b.dataset.v; const on=v===undefined?!!Z[k]:Z[k]===v; b.setAttribute('aria-pressed',on); const w=b.querySelector('.aa'); if(w) w.textContent=on?'An':'Aus'; }
  for(const k of['L','R','H']) M['stoff'+k].emissive.set('#000000'); emisLicht();
  hockerFarbe(); if(!erst) lichtNeu(); dreck(3);
}
/* Fertiges Licht (bauen/licht.py), gilt für die Grundstellung des Stands */
const grund=()=>Z.menschen==='alle'&&Z.blende&&Z.halle, lichtName=()=>VARIANTE==='v3'?'a':'b';
async function lichtLaden(){ if(BACKEN||Q.has('live')||!grund()) return false; const d=lichtName(); if(!d) return false; const u=url(`licht/${d}.webp`), j=url(`licht/info-${d}.json`); if(!u||!j) return false;
  try{ const info=EIN?JSON.parse(j):await fetch(j).then(r=>r.ok?r.json():null); if(!info||info.b!==L.B||info.h!==L.H||info.np!==L.np) return false; const bild=q=>new Promise((res,rej)=>{ const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=url(q); }); const [f,e]=await Promise.all([bild(`licht/${d}.webp`),bild(`licht/${d}-p.webp`)]); if(!grund()||lichtName()!==d) return true; const c=document.createElement('canvas'); c.width=L.B; c.height=L.H; const x=c.getContext('2d'); x.drawImage(f,0,0); x.drawImage(e,0,L.y0); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.NoColorSpace; L.laden(t); dreck(3); return true; }catch(e){ return false; } }
async function lichtNeu(){ if(!await lichtLaden()) neuesLicht(); }
function schalte(k,v){ if(Z[k]===v) return; if(k==='variante'){ wechsle(v); return; } Z[k]=v; anwenden(k==='masse'||k==='hocker'); adresse(); }
/* Variante wechseln: andere Möbel, anderes Licht, deshalb neu laden (Adresse oder #variante=… im eingebetteten Modell) */
function wechsle(v){ const h=new URLSearchParams(location.hash.slice(1)); h.set('variante',v); if(Z.masse) h.set('masse','an'); else h.delete('masse'); if(Z.ansicht) h.set('ansicht',Z.ansicht);
  if(location.protocol==='blob:'||!location.search.includes('variante=')){ location.hash=h.toString(); location.reload(); }
  else { const p=new URLSearchParams(location.search); p.set('variante',v); location.search=p.toString(); } }
function adresse(){ if(SHOT) return; const p=new URLSearchParams(); for(const [k,d] of[['blende',true],['halle',true],['masse',false]]) if(Z[k]!==d) p.set(k,Z[k]?1:0); if(Z.menschen!=='alle') p.set('menschen',Z.menschen); if(Z.boden!=='violett') p.set('boden',Z.boden); if(Z.hocker!=='bunt') p.set('hocker',Z.hocker); if(Z.wand!=='violett') p.set('wand',Z.wand); if(Z.licht!=='konzept') p.set('licht',Z.licht); if(Z.ansicht&&Z.ansicht!=='gang') p.set('ansicht',Z.ansicht); if(VARIANTE!=='v3') p.set('variante',VARIANTE); try{ history.replaceState(null,'',location.pathname+(p.size?'?'+p:'')); }catch(e){} }

/* ================================================================ KAMERA */
let fahrt=null, rund=null;
const hoch=()=>innerWidth/innerHeight<.8;
function sicht(n){ const a=ANSICHT[n], q=hoch()&&a.h?a.h:a; return {p:V3(...q.p),z:V3(...q.z),f:q===a||n==='oben'?(SHOT&&a.fs)||a.f||1:1}; }
let fz=1; const linse=f=>{ if(f===fz) return; fz=f; camera.fov=fovB*fz; camera.updateProjectionMatrix(); };
const sanft=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
function fahre(p,z,ms,f=1){ rund=null; knopfRund(); if(RUHIG||ms<=0){ linse(f); camera.position.copy(p); steuer.target.copy(z); steuer.update(); dreck(); return; } fahrt={t0:performance.now(),ms,f0:fz,f,p0:camera.position.clone(),z0:steuer.target.clone(),p,z}; steuer.enabled=true; dreck(); }
function ansicht(n,ms=1500){ Z.ansicht=n; const s=sicht(n); fahre(s.p,s.z,ms,s.f); knopfAns(); adresse(); }
function knopfAns(){ document.querySelectorAll('[data-ans]').forEach(b=>b.setAttribute('aria-pressed',!rund&&b.dataset.ans===Z.ansicht)); }
function knopfRund(){ document.querySelectorAll('[data-rund]').forEach(b=>b.setAttribute('aria-pressed',!!rund)); }
function rundgang(){ if(rund){ rund=null; knopfRund(); return; } fahrt=null; const P=RUNDGANG.map(k=>V3(...k[0])), Tg=RUNDGANG.map(k=>V3(...k[1])); if(hoch()){ P[0].z+=1.2;P[1].z+=1.0;P.at(-1).set(...ANSICHT.gang.h.p); Tg.at(-1).set(...ANSICHT.gang.h.z); } P.unshift(camera.position.clone()); Tg.unshift(steuer.target.clone()); rund={t0:performance.now(),p:new THREE.CatmullRomCurve3(P,false,'centripetal'),z:new THREE.CatmullRomCurve3(Tg,false,'centripetal')}; knopfRund(); Z.ansicht=''; knopfAns(); dreck(); }
function stopp(){ if(rund||fahrt){ rund=null; fahrt=null; knopfRund(); } if(Z.ansicht){ Z.ansicht=''; knopfAns(); } }
/* Möbel als Sperrkörper für die Kamera */
const sperren=()=>{ const S=STAND,k=.07,m=(x,z,b,t,h)=>[x-b/2-k,x+b/2+k,z-t/2-k,z+t/2+k,h+k];
  const l=FLAECHEN.filter(f=>f.r).map(f=>m(f.r[0],f.r[1],f.r[2],f.r[3],f.n==='Stele'?STO+STAND.haube.h:f.n==='Weinkühler'?WE.h:TH.h)); l.push(m(S.saeule.x,-1.78,.9,.43,8));
  if(S.screen1) l.push(m(S.screen1.x,S.screen1.z,.84,.2,2.1));
  for(const o of S.hocker) l.push(m(o.x,o.z,o.d,o.d,o.h+.05)); for(const o of S.tische) l.push(m(o.x,o.z,o.d,o.d,o.h+.05));
  return l; };
let SP=null;
function kollision(){ const c=camera.position; if(c.y<.12) c.y=.12; SP=SP||sperren(); for(const s of SP){ if(c.x>s[0]&&c.x<s[1]&&c.z>s[2]&&c.z<s[3]&&c.y<s[4]){ const d=[c.x-s[0],s[1]-c.x,c.z-s[2],s[3]-c.z,s[4]-c.y], i=d.indexOf(Math.min(...d)); if(i===0)c.x=s[0]; else if(i===1)c.x=s[1]; else if(i===2)c.z=s[2]; else if(i===3)c.z=s[3]; else c.y=s[4]; } } }
/* Was die Sicht versperrt, blendet aus */
const blend={wandL:1,wandR:1,wandH:1,halle:1,gegenueber:1};
function ausblenden(dt){
  const c=camera.position, hw=STAND.b/2, ht=STAND.t/2, v=Z.wand==='violett', xi=v?IN:hw, zi=v?POP.rueck:-ht, drin=c.z<ht&&c.z>-ht;
  const ziel={wandL:c.x<-xi+.02&&(drin||c.x<-hw)?0:1,wandR:c.x>xi-.02&&(drin||c.x>hw)?0:1,wandH:c.z<zi+.02&&Math.abs(c.x)<hw+.5?0:1}; let bew=false;
  if(c.z>ht){ if(Math.abs(c.x)<8){ if(c.x<-hw&&c.z<ht+.2) ziel.wandL=0; else if(c.x<-hw) ziel.wandL=c.y>2.6?0:1; if(c.x>hw) ziel.wandR=c.y>2.6?0:1; } }
  for(const k of['wandL','wandR','wandH']){ const z=ziel[k]; let w=blend[k]; const n=RUHIG||SHOT?z:w+(z-w)*Math.min(1,dt*9); if(Math.abs(n-z)<.01) w=z; else w=n; if(w!==blend[k]) bew=true; blend[k]=w; const s=k.slice(4);
    for(const m of[M['wand'+s],M['profil'+s],M['stoff'+s],M['stoffP'+s],M['fuge'+s]]){ m.transparent=w<1; m.opacity=w; m.depthWrite=w>.5; }
    gruppen[k].visible=w>.02; gruppen['pop'+s].visible=w>.02&&v; if(gruppen['messe'+s]) gruppen['messe'+s].visible=w>.02&&!v; }
  gruppen.decke.visible=Z.halle&&c.y<7; gruppen.saeule.visible=c.y<4; gruppen.gegenueber.visible=Z.halle&&c.z<4.9&&c.y<6; gruppen.halle.visible=Z.halle&&!(Math.abs(c.x)>hw+.02&&c.z<ht&&c.z>-ht-2&&c.y<3&&Math.abs(c.x)<6)&&!(c.z<-ht&&c.y<4);
  return bew;
}
/* Doppeltippen: Boden = dorthin gehen, Ding = heranzoomen */
const strahl=new THREE.Raycaster(); let letzterTipp=0, tx=0,ty=0;
const ohneTreffer=new Set([glasMat,glasKante,trinkglas,wasserMat]);
function doppel(ev){
  const r=canvas.getBoundingClientRect(); strahl.setFromCamera(new THREE.Vector2((ev.clientX-r.left)/r.width*2-1,-(ev.clientY-r.top)/r.height*2+1),camera);
  const h=strahl.intersectObjects(scene.children,true).find(h=>!ohneTreffer.has(h.object.material)&&h.object.material.blending!==THREE.AdditiveBlending&&sichtKette(h.object)&&h.object.renderOrder<4); if(!h) return; const p=h.point;
  if(p.y<.03&&Math.abs(p.x)<6&&p.z<6){ const d=p.clone().sub(camera.position).setY(0).normalize(); const st=V3(p.x,1.62,p.z); fahre(st,st.clone().addScaledVector(d,.9).setY(1.42),1400); }
  else { const d=camera.position.distanceTo(p), w=Math.max(.34,Math.min(d*.42,1.3)), v=camera.position.clone().sub(p).normalize(); const q=p.clone().addScaledVector(v,w); q.y=Math.max(.3,q.y); fahre(q,p.clone(),1100); }
  Z.ansicht=''; knopfAns();
}
const sichtKette=o=>{ while(o){ if(!o.visible) return false; o=o.parent; } return true; };
canvas.addEventListener('dblclick',doppel);
canvas.addEventListener('pointerup',e=>{ if(e.pointerType==='mouse') return; const t=performance.now(); if(t-letzterTipp<320&&Math.hypot(e.clientX-tx,e.clientY-ty)<26){ doppel(e); letzterTipp=0; } else { letzterTipp=t; tx=e.clientX; ty=e.clientY; } });
canvas.addEventListener('pointerdown',stopp); canvas.addEventListener('wheel',stopp,{passive:true});
steuer.addEventListener('change',()=>dreck());
const tasten=new Set(); addEventListener('keydown',e=>{ if(e.target.closest&&e.target.closest('button')&&!e.key.startsWith('Arrow')&&!/^[wasd]$/i.test(e.key)) return; const k=e.key.toLowerCase(); if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){ tasten.add(k); stopp(); dreck(); e.preventDefault(); } if(k==='escape') blatt(false); }); addEventListener('keyup',e=>tasten.delete(e.key.toLowerCase())); addEventListener('blur',()=>tasten.clear());
const _v=V3(0,0,0),_s=V3(0,0,0);
function gehen(dt){ if(!tasten.size) return; camera.getWorldDirection(_v).setY(0).normalize(); _s.set(-_v.z,0,_v.x); const g=dt*1.5, f=(tasten.has('arrowup')||tasten.has('w')?1:0)-(tasten.has('arrowdown')||tasten.has('s')?1:0), q=(tasten.has('arrowright')||tasten.has('d')?1:0)-(tasten.has('arrowleft')||tasten.has('a')?1:0); const d=_v.multiplyScalar(f*g).addScaledVector(_s,q*g); camera.position.add(d); steuer.target.add(d); dreck(); }

/* ================================================================ TIEFENSCHÄRFE (nur Ansicht Vitrine, Kamera in Ruhe) */
const DOF={rt:null,an:false};
const dofMat=new THREE.ShaderMaterial({uniforms:{tF:{value:null},tD:{value:null},uN:{value:.03},uFar:{value:90},uFok:{value:.8},uPx:{value:new THREE.Vector2()},uStark:{value:1}},depthTest:false,depthWrite:false,
  vertexShader:'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader:`uniform sampler2D tF,tD; uniform float uN,uFar,uFok,uStark; uniform vec2 uPx; varying vec2 vU;
  float tiefe(vec2 q){ float z=texture2D(tD,q).x*2.-1.; return 2.*uN*uFar/(uFar+uN-z*(uFar-uN)); }
  float coc(float d){ return clamp((abs(1./uFok-1./d)*uFok-.09)*uStark*2.4,0.,1.); }
  void main(){ float d0=tiefe(vU); float c0=coc(d0); vec3 s=texture2D(tF,vU).rgb; float w=1.;
    for(int i=0;i<40;i++){ float k=float(i)+.5; float a=k*2.39996; float r=sqrt(k/40.); vec2 o=vec2(cos(a),sin(a))*r*14.*uPx;
      vec2 q=vU+o*max(c0,.0); float dq=tiefe(q); float cq=coc(dq); float g=dq<d0-.05?cq:min(cq,c0); g=smoothstep(r-.15,r+.05,g*1.)*1.; s+=texture2D(tF,q).rgb*g; w+=g; }
    gl_FragColor=vec4(s/w,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`});
const dofSzene=new THREE.Scene(); { const q=new THREE.Mesh(new THREE.PlaneGeometry(2,2),dofMat); q.frustumCulled=false; dofSzene.add(q); }
const dofKam=new THREE.Camera(), FLASCHE=V3(ST.x,STO+.11,ST.z);
function dofGroesse(){ const w=Math.round(W*dpr), h=Math.round(H*dpr); if(!DOF.rt){ DOF.rt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:4}); DOF.rt.depthTexture=new THREE.DepthTexture(w,h); DOF.rt.depthTexture.type=THREE.UnsignedIntType; } else DOF.rt.setSize(w,h); dofMat.uniforms.uPx.value.set(1/w,1/h).multiplyScalar(w/1920*1.0); }
function zeichnen(){
  const an=Z.ansicht==='vitrine'&&!fahrt&&!rund&&!Q.has('nodof');
  if(!an){ renderer.render(scene,camera); return; }
  if(!DOF.rt||DOF.rt.width!==Math.round(W*dpr)) dofGroesse();
  renderer.setRenderTarget(DOF.rt); renderer.clear(); renderer.render(scene,camera); renderer.setRenderTarget(null);
  const u=dofMat.uniforms; u.tF.value=DOF.rt.texture; u.tD.value=DOF.rt.depthTexture; u.uN.value=camera.near; u.uFar.value=camera.far; u.uFok.value=camera.position.distanceTo(FLASCHE); renderer.render(dofSzene,dofKam);
}

/* ================================================================ BILD */
let schmutz=3; const dreck=(n=2)=>{ schmutz=Math.max(schmutz,n); };
let dpr=1, W=0,H=0, fovB=36;
function groesse(){
  W=innerWidth; H=innerHeight; dpr=SHOT?devicePixelRatio:Math.min(devicePixelRatio||1,2)*skala; renderer.setPixelRatio(dpr); renderer.setSize(W,H,false); const a=W/H; camera.aspect=a; fovB=a>1.25?36:a<.75?56:56-(a-.75)/.5*20; camera.fov=fovB*fz;
  const fuss=SHOT?0:Math.min(74,H*.1); camera.setViewOffset(W,H,0,fuss/2,W,H); camera.updateProjectionMatrix();
  const f=MOBIL?.4:.5; spiegel.rt.setSize(Math.round(W*dpr*f),Math.round(H*dpr*f)); boden.material.uniforms.uPx.value.set(1/spiegel.rt.width,1/spiegel.rt.height).multiplyScalar(1.6); dreck(3);
}
/* Wortmarke und Titel: weiß auf Dunkel, violett auf Hell */
const kopf=document.querySelector('header'), _px=new Uint8Array(4*24*4);
function kopfFarbe(){ const gl=renderer.getContext(); for(const [k,el] of[['kl',kopf.querySelector('.w').offsetParent?kopf.querySelector('.w'):kopf.querySelector('.v')],['kr',kopf.querySelector('h1')]]){ const r=el.getBoundingClientRect(); let s=0; for(let i=0;i<4;i++){ gl.readPixels(Math.round((r.left+r.width*(i+.5)/4)*dpr),Math.round((H-(r.top+r.bottom)/2)*dpr),2,2,gl.RGBA,gl.UNSIGNED_BYTE,_px); s+=(_px[0]*.3+_px[1]*.59+_px[2]*.11)/4; } const hell=kopf.classList.contains(k); if(hell?s<112:s>138) kopf.classList.toggle(k); } }
let tempo=MOBIL?1:3, skala=1, zeiten=[], zuletzt=0, bilder=0, bereit=false, fpsZeit=[], vidBereit=false;
/* Video: jedes neue Bild des Logotanzes zeichnet neu, sonst ruht der Stand */
const rvfc=typeof vid.requestVideoFrameCallback==='function';
function vidBild(){ rueckZeichnen(); dreck(1); if(++vidTakt%3===0) scheinNeu(); vid.requestVideoFrameCallback(vidBild); }
function rahmen(t){
  requestAnimationFrame(rahmen); const dt=Math.min(.1,(t-zuletzt)/1000||.016); zuletzt=t;
  gehen(dt);
  if(fahrt){ const k=Math.min(1,(t-fahrt.t0)/fahrt.ms), s=sanft(Math.max(0,k)); camera.position.lerpVectors(fahrt.p0,fahrt.p,s); if(fahrt.p0.y<3&&fahrt.p.y<3) camera.position.y+=Math.sin(Math.PI*s)*.02; steuer.target.lerpVectors(fahrt.z0,fahrt.z,s); linse(fahrt.f0+(fahrt.f-fahrt.f0)*s); if(k>=1) fahrt=null; dreck(); }
  if(rund){ const k=Math.max(0,t-rund.t0)/30000; linse(fz+((k>.85&&!hoch()?1.2:1)-fz)*Math.min(1,dt*3)); if(k>=1){ rund=null; Z.ansicht='gang'; knopfRund(); knopfAns(); } else { const s=k*k*(3-2*k)*.35+k*.65; rund.p.getPoint(Math.min(1,s),camera.position); rund.z.getPoint(Math.min(1,s),steuer.target); } dreck(); }
  // Screen 2: neue Tafel nur, wenn sie sich ändert
  if(bereit&&!BACKEN){ const ts=SEQ_FEST!==null?SEQ_FEST:(t-seqT0)/1000; if(seqBild(ts)){ scheinNeu(); dreck(1); } if(!rvfc&&!vid.paused){ rueckZeichnen(); dreck(1); } }
  steuer.update(); kollision(); camera.updateMatrixWorld(); if(ausblenden(dt)) dreck();
  const ruht=schmutz<=0&&!fahrt&&!rund;
  if(lichtAn&&!L.fertig){ if(dt<.020) tempo=Math.min(L.streifen*3,tempo+.5); else if(dt>.026) tempo=Math.max(1,tempo*.7); if(L.schritt(SHOT?L.streifen*4:Math.max(1,Math.round(ruht?tempo:tempo*.4)))) dreck(1); }
  if(SHOT&&bereit&&L.fertig&&!window.READY) dreck(1);
  if(schmutz<=0) return; schmutz--;
  renderer.info.reset(); spiegeln(); zeichnen(); bilder++; fpsZeit.push(t); if(fpsZeit.length>240) fpsZeit.shift(); if(!SHOT&&(schmutz===0||bilder%12===0)) kopfFarbe();
  if(Z.masse) marken.forEach(m=>{ const p=m.p.clone().project(camera), s=p.z<1&&Math.abs(p.x)<1.1&&Math.abs(p.y)<1.1; m.e.style.visibility=s?'visible':'hidden'; if(s) m.e.style.transform=`translate(-50%,-50%) translate(${((p.x+1)/2*W).toFixed(1)}px,${((1-p.y)/2*H).toFixed(1)}px)`; });
  // Bildrate: wird es zäh, sinkt die Auflösung
  if(!SHOT&&bereit&&(fahrt||rund||tasten.size)){ zeiten.push(dt*1000); if(zeiten.length>=50){ zeiten.sort((a,b)=>a-b); const md=zeiten[25]; zeiten=[]; if(md>22&&skala>.55){ skala=Math.max(.55,skala*.84); groesse(); } } }
  if(SHOT&&L.fertig&&bereit&&vidBereit&&!SEITEN.L.film.seeking&&!SEITEN.R.film.seeking&&bilder>6) window.READY=true;
}
window.STANDINFO=()=>({dreiecke:renderer.info.render.triangles,zuege:renderer.info.render.calls,atlas:[L.B,L.H],punkte:L.np,felder:L.felder.length,koerper:L.prims.length,skala,dpr,kamera:camera.position.toArray().map(v=>+v.toFixed(2)),ziel:steuer.target.toArray().map(v=>+v.toFixed(2)),aufstellung:AUFSTELLUNG,video:{bereit:vid.readyState,laeuft:!vid.paused,zeit:+vid.currentTime.toFixed(2)},fps:fpsZeit.length>20?+((fpsZeit.length-1)/((fpsZeit.at(-1)-fpsZeit[0])/1000)).toFixed(1):null});
window.LICHT=L; window.LICHTBILD=()=>L.bild(); window.STANDDEMO=()=>rundgang();

/* ================================================================ OBERFLÄCHE */
const blattEl=document.getElementById('blatt'), mehr=document.getElementById('mehr');
function blatt(auf){ blattEl.classList.toggle('auf',auf); mehr.setAttribute('aria-expanded',auf); }
mehr.addEventListener('click',()=>blatt(!blattEl.classList.contains('auf')));
document.addEventListener('pointerdown',e=>{ if(blattEl.classList.contains('auf')&&!e.target.closest('#blatt,#mehr')) blatt(false); });
document.querySelectorAll('[data-ans]').forEach(b=>b.addEventListener('click',()=>ansicht(b.dataset.ans)));
document.querySelectorAll('[data-rund]').forEach(b=>b.addEventListener('click',rundgang));
document.querySelectorAll('[data-k]').forEach(b=>b.addEventListener('click',()=>schalte(b.dataset.k,b.dataset.v===undefined?!Z[b.dataset.k]:b.dataset.v)));
if(SHOT) document.body.classList.add('shot');
document.querySelector('header h1').textContent=`BIOFACH 2027 · ${VA.name}`; document.title=`SANNIS BIOFACH 2027 · Stand 1-267 · ${VA.name} ${VA.titel}`;
/* Video läuft stumm; verweigert der Browser das Abspielen, startet es beim ersten Tippen */
const spielen=()=>{ const p=vid.play(); if(p&&p.catch) p.catch(()=>{}); };
document.addEventListener('pointerdown',()=>{ if(vid.paused&&!SHOT) spielen(); },{once:true});
document.addEventListener('visibilitychange',()=>{ if(SHOT||BACKEN) return; if(document.hidden) vid.pause(); else spielen(); });

/* ================================================================ START */
(async()=>{
  const [bodenT,tep,wmV,still,senk,om]=await Promise.all([tex('tex/boden.jpg',{rep:1,roh:1}),tex('tex/teppich.jpg',{rep:1}),tex('assets/wortmarke-violett.png'),ladeBild('assets/logotanz-still.jpg'),ladeBild('assets/outro-seite-still.jpg'),ladeBild('assets/omega3-weiss.png'),document.fonts&&document.fonts.load('700 100px "SANNIS Display"')]);
  { const q=BACKEN?null:videoQuelle('assets/outro-seite-700.mp4'); for(const S of Object.values(SEITEN)){ Object.assign(S.bilder,{outroStill:senk,omega:om,outro:S.film}); if(q){ S.film.src=q; S.film.load(); } } }
  M.teppich.map=tep;
  bau(); hockerBau(); screens(); halle(); hallenboden(bodenT); masse(); await figuren(); scheine();
  /* Blende vorn mit Wortmarke (Originaldatei) */
  { const g='blende', S=STAND, y=S.wand-.30; quader(0,y,S.t/2-.007,S.b,.30,.04,'weiss',g,{dichte:120,alb:[.85,.85,.86]}); const h=.10, w=h*1965/316 /* Rand = S: links, oben, unten je 10 cm */, p=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:wmV,transparent:true,toneMapped:false})); p.position.set(-S.b/2+h+w/2,y+.15,S.t/2+.0145); gruppe(g).add(p); for(const s of[-1,1]) teil(box(.054,S.wand-.30,.054,1,10,1),'satin','#e0e1e5',g,lage(s*(S.b/2-.02),0,S.t/2-.02)); }
  L.packen(); offen.forEach(f=>f());
  /* Eimer zu je einem Netz zusammenfassen */
  for(const [k,l] of eimer){ const [g,m]=k.split('|'); const geo=mergeGeometries(l.map(x=>{ if(M[m].userData.modus==='p') x.deleteAttribute('uv'); return x; }),false); const me=new THREE.Mesh(geo,M[m]); if(m==='gast'){ const d=new THREE.Mesh(geo,tiefe); d.renderOrder=2; gruppe(g).add(d); me.renderOrder=3; } gruppe(g).add(me); }
  eimer.clear();
  await Promise.all(Object.entries(etikEimer).map(async([k,l])=>{ const [g,n,d]=k.split('|'), t=await tex(`tex/${n}.webp`), geo=mergeGeometries(l); const m=mitLicht(new THREE.MeshStandardMaterial({map:t,roughness:.5,envMapIntensity:.5,emissive:'#fff',emissiveMap:t,emissiveIntensity:d?.0:.30,color:d?'#1c1a1a':'#fff',toneMapped:false,alphaTest:.5}),'p',L); gruppe(g).add(new THREE.Mesh(geo,m)); }));
  for(const n of['wandL','wandR','wandH','popL','popR','popH','messeL','messeR','halle','decke','gegenueber','masse','blende','unten']) gruppe(n);
  groesse(); addEventListener('resize',()=>{ groesse(); if(Z.ansicht&&!fahrt){ const s=sicht(Z.ansicht); camera.position.copy(s.p); steuer.target.copy(s.z); } });
  emisFuellen(still); anwenden(true); lichtAn=true; neuesLicht();
  const s=sicht(Z.ansicht); camera.position.copy(s.p); steuer.target.copy(s.z); linse(s.f); steuer.update(); knopfAns();
  // Video: Quelle setzen; im Shot auf ein festes Bild, sonst stumm in Schleife
  if(!BACKEN){ vid.src=videoQuelle(); if(VID_FEST!==null){ vid.addEventListener('loadeddata',()=>{ vid.currentTime=VID_FEST; },{once:true}); vid.addEventListener('seeked',()=>{ rueckZeichnen(); vidBereit=true; scheinNeu(); dreck(3); },{once:true}); vid.load(); } else { vidBereit=true; vid.load(); spielen(); if(rvfc) vid.requestVideoFrameCallback(vidBild); } } else vidBereit=true;
  // Vor dem ersten Bild: fertig gerechnetes Licht laden, sonst anlaufen lassen
  if(!await lichtLaden()) for(let i=0;i<24;i++){ L.schritt(L.streifen); await new Promise(r=>requestAnimationFrame(r)); }
  seqT0=performance.now(); bereit=true; document.body.classList.add('bereit'); requestAnimationFrame(rahmen);
  if(!SHOT&&!RUHIG&&Z.ansicht==='gang'){ camera.position.set(s.p.x-2.6,2.5,s.p.z+1.6); steuer.target.copy(s.z); fahre(s.p,s.z,2000,s.f); Z.ansicht='gang'; knopfAns(); }
})();
