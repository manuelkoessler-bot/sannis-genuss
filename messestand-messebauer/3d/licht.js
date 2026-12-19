/* ================================================================
   LICHT: kleiner Pfadverfolger auf der Grafikkarte.
   Alle großen Flächen liegen in einem Lichtatlas (ein Feld je Fläche), alle
   kleinen Teile und Figuren bekommen ihr Licht je Eckpunkt. Verdeckt wird über
   einfache Ersatzkörper (Quader, Zylinder, Ellipsoide). Das Ergebnis läuft
   über einige hundert Bilder zusammen und kostet danach nichts mehr.
   ================================================================ */
import * as THREE from './vendor/three.module.min.js';

const VERT_FELD=`precision highp float;
in vec2 position; in vec4 rect; in vec3 iO,iU,iV; in float iDet;
uniform vec2 uGr; out vec2 vT; flat out vec3 fO,fU,fV,fN; flat out float fDet,fPkt; flat out vec4 fRect;
void main(){ vec2 px=rect.xy+position*rect.zw; vT=(position*rect.zw-1.5)/(rect.zw-3.); fO=iO;fU=iU;fV=iV;fN=normalize(cross(iU,iV)); fDet=iDet; fPkt=0.; fRect=rect;
 gl_Position=vec4(px/uGr*2.-1.,0.,1.); }`;
const VERT_PKT=`precision highp float;
in vec3 position,normal; in vec2 texel; uniform vec2 uGr; out vec2 vT; flat out vec3 fO,fU,fV,fN; flat out float fDet,fPkt; flat out vec4 fRect;
void main(){ fO=position; fU=vec3(0.); fV=vec3(0.); fN=normalize(normal); fDet=0.; fPkt=1.; vT=vec2(0.); fRect=vec4(0.); gl_Position=vec4((texel+.5)/uGr*2.-1.,0.,1.); gl_PointSize=1.; }`;
const FRAG=`precision highp float; precision highp int; precision highp sampler2D;
in vec2 vT; flat in vec3 fO,fU,fV,fN; flat in float fDet,fPkt; flat in vec4 fRect; out vec4 aus;
uniform sampler2D uPrim,uEmis; uniform int uN,uNS,uSpp,uStart,uBounce; uniform float uAlpha;
uniform vec3 uSpotP[10],uSpotD[10],uSpotC[10]; uniform vec3 uSpotK[10]; uniform int uNSp; uniform vec3 uHimmel,uHorizont,uGang; uniform vec3 uTeppich; uniform float uLeucht;
uint st; float rnd(){ st=st*747796405u+2891336453u; uint w=((st>>((st>>28u)+4u))^st)*277803737u; w=(w>>22u)^w; return float(w)/4294967296.; }
vec3 kos(vec3 n,float a,float b){ float p=6.2831853*a; float z=b*2.-1.; float r=sqrt(max(0.,1.-z*z)); return normalize(n+vec3(r*cos(p),r*sin(p),z)*.999); }
struct Hit{float t; vec3 n; vec3 alb; vec3 em;};
bool spur(vec3 ro,vec3 rd,float tmax,bool schatten,bool erst,inout Hit h){
  bool ja=false; float T=tmax; int wer=-1; vec3 nn=vec3(0.); vec3 loc=vec3(0.);
  int N=uN; if(fDet>.5) N+=uNS;
  for(int i=0;i<N;i++){
    vec4 a=texelFetch(uPrim,ivec2(0,i),0), b=texelFetch(uPrim,ivec2(1,i),0);
    float art=a.w; vec3 o=ro-a.xyz;
    if(art<.5){
      vec3 d=rd; float s=b.w; if(s!=0.){ float c=sqrt(1.-s*s); o=vec3(c*o.x-s*o.z,o.y,s*o.x+c*o.z); d=vec3(c*d.x-s*d.z,d.y,s*d.x+c*d.z); }
      vec3 m=1./(d+vec3(1e-7)); vec3 nm=m*o,k=abs(m)*b.xyz; vec3 t1=-nm-k,t2=-nm+k; float tn=max(max(t1.x,t1.y),t1.z),tf=min(min(t2.x,t2.y),t2.z);
      if(tn>tf||tf<0.) continue;
      if(tn<0.){ if(erst&&fPkt<.5){ h.t=0.; h.alb=vec3(0.); h.em=vec3(0.); h.n=vec3(0.); return true; } continue; }
      if(tn<T){ T=tn; wer=i; ja=true; if(schatten) return true; vec3 q=-sign(d)*step(t1.yzx,t1.xyz)*step(t1.zxy,t1.xyz); loc=vec3(q.z,o.x+d.x*tn,o.y+d.y*tn);
        if(s!=0.){ float c=sqrt(1.-s*s); q=vec3(c*q.x+s*q.z,q.y,-s*q.x+c*q.z);} nn=q; }
    } else if(art<1.5){
      float A=dot(rd.xz,rd.xz), B=dot(o.xz,rd.xz), C=dot(o.xz,o.xz)-b.x*b.x;
      if(C<0.&&abs(o.y)<b.y){ if(erst&&fPkt<.5){ h.t=0.; h.alb=vec3(0.); h.em=vec3(0.); h.n=vec3(0.); return true; } continue; }
      float D=B*B-A*C; if(D<0.) continue; float t=(-B-sqrt(D))/max(A,1e-7); float y=o.y+t*rd.y;
      if(t>0.&&abs(y)<b.y){ if(t<T){ T=t; wer=i; ja=true; if(schatten) return true; vec3 p=o+rd*t; nn=vec3(p.x,0.,p.z)/b.x; loc=vec3(0.);} }
      else { float cy=-sign(rd.y)*b.y; t=(cy-o.y)/(rd.y+1e-7); if(t>0.&&t<T){ vec2 p=o.xz+rd.xz*t; if(dot(p,p)<b.x*b.x){ T=t; wer=i; ja=true; if(schatten) return true; nn=vec3(0.,-sign(rd.y),0.); loc=vec3(0.);} } }
    } else {
      vec3 oo=o/b.xyz, dd=rd/b.xyz; float A=dot(dd,dd),B=dot(oo,dd),C=dot(oo,oo)-1.; if(C<0.) continue; float D=B*B-A*C; if(D<0.) continue;
      float t=(-B-sqrt(D))/A; if(t>0.&&t<T){ T=t; wer=i; ja=true; if(schatten) return true; nn=normalize((oo+dd*t)/b.xyz); loc=vec3(0.); }
    }
  }
  if(schatten) return false;
  if(rd.y<-1e-5){ float t=-ro.y/rd.y; if(t>0.&&t<T){ T=t; ja=true; wer=-2; nn=vec3(0.,1.,0.); } }
  if(!ja) return false;
  h.t=T; h.n=nn; h.em=vec3(0.);
  if(wer==-2){ vec2 p=(ro+rd*T).xz; h.alb=(abs(p.x)<1.5&&abs(p.y)<2.)?uTeppich:vec3(.10,.10,.105); }
  else { vec4 c=texelFetch(uPrim,ivec2(2,wer),0); h.alb=c.rgb; if(c.w>=0.&&abs(loc.x)>.5){ vec4 b=texelFetch(uPrim,ivec2(1,wer),0); float u=loc.y/(2.*b.x)+.5, v=loc.z/(2.*b.y)+.5; float hin=loc.x<0.?1.:0.; if(hin>.5) u=1.-u;
      u=clamp(u,.04,.96); float sp=c.w*2.+hin; vec3 e=texture(uEmis,vec2((sp+u)/10.,v)).rgb; h.em=pow(e,vec3(.68))*uLeucht; h.alb=vec3(.1); } }
  return true;
}
vec3 strahler(vec3 p,vec3 n){
  float nS=float(uNSp); int i=min(uNSp-1,int(rnd()*nS)); vec3 K=uSpotK[i]; vec3 q=uSpotP[i]+(vec3(rnd(),rnd(),rnd())-.5)*K.z; vec3 d=q-p; float r2=dot(d,d); d/=sqrt(r2); float c=dot(n,d); if(c<=0.) return vec3(0.);
  float k=smoothstep(K.x,K.y,dot(-d,uSpotD[i])); if(k<=0.) return vec3(0.); Hit h; if(spur(p,d,sqrt(r2)-max(.04,K.z*.35),true,false,h)) return vec3(0.); return uSpotC[i]*(nS*k*c/r2);
}
vec3 himmel(vec3 d){ return mix(uHorizont,uHimmel,smoothstep(-.05,.85,d.y))+uGang*smoothstep(.02,.5,d.y)*max(0.,d.z); }
void main(){
  vec2 t=clamp(vT,0.,1.); vec3 P=fO+fU*t.x+fV*t.y+fN*.003; ivec2 px=ivec2(gl_FragCoord.xy); vec3 sum=vec3(0.);
  st=uint(px.x)*1973u+uint(px.y)*9277u+26699u; float r0=rnd(),r1=rnd(); st+=uint(uStart)*7919u; rnd();
  for(int s=0;s<uSpp;s++){
    float k=float(uStart+s); vec3 L=strahler(P,fN); vec3 rd=kos(fN,fract(r0+k*.7548776662),fract(r1+k*.5698402910)); vec3 ro=P,Th=vec3(1.);
    for(int b=0;b<uBounce;b++){
      Hit h; if(!spur(ro,rd,60.,false,b==0,h)){ L+=Th*himmel(rd); break; }
      L+=Th*h.em; if(h.t<=0.) break; Th*=h.alb; if(max(Th.r,max(Th.g,Th.b))<.02) break; ro=ro+rd*h.t+h.n*.003; L+=Th*strahler(ro,h.n); rd=kos(h.n,rnd(),rnd());
      if(b==uBounce-1) L+=Th*.12;
    }
    sum+=min(L,vec3(6.));
  }
  aus=vec4(sum/float(uSpp),uAlpha);
}`;
const FRAG_FILTER=`precision highp float; uniform sampler2D uQ; in vec2 vT; flat in vec3 fO,fU,fV,fN; flat in float fDet,fPkt; flat in vec4 fRect; uniform float uS; out vec4 aus;
void main(){ ivec2 p=ivec2(gl_FragCoord.xy); ivec2 lo=ivec2(fRect.xy), hi=ivec2(fRect.xy+fRect.zw)-1; vec3 s=vec3(0.); float w=0.;
 for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){ float g=exp(-float(x*x+y*y)/(2.*uS*uS)); s+=g*texelFetch(uQ,clamp(p+ivec2(x,y),lo,hi),0).rgb; w+=g; } aus=vec4(s/w,1.); }`;
const FRAG_KOPIE=`precision highp float; uniform sampler2D uQ; in vec2 vT; flat in vec3 fO,fU,fV,fN; flat in float fDet,fPkt; flat in vec4 fRect; out vec4 aus; void main(){ aus=vec4(texelFetch(uQ,ivec2(gl_FragCoord.xy),0).rgb,1.); }`;

export class Licht{
  constructor(renderer){
    this.r=renderer; this.q=1; this.felder=[]; this.pkt=[]; this.prims=[]; this.n=0; this.ziel=360; this.anz={value:null}; this.bounce=3; this.streifen=10; this.sl=0;
  }
  /* Fläche o + u·s + v·t, Normale u×v, Dichte in Pixel je Meter */
  feld(o,u,v,dichte,det){ const f={o,u,v,w:Math.max(5,Math.ceil(u.length()*dichte*this.q)+3),h:Math.max(5,Math.ceil(v.length()*dichte*this.q)+3),det:det?1:0}; this.felder.push(f); return f; }
  /* Eckpunkte in Weltkoordinaten; gibt ein Attribut zurück, das nach packen() gefüllt ist */
  punkte(pos,nor){ const n=pos.length/3, e={pos,nor,n,attr:new THREE.BufferAttribute(new Float32Array(n*2),2)}; this.pkt.push(e); return e.attr; }
  prim(p){ this.prims.push(p); return p; }
  packen(){
    const B=this.B=Math.min(2048,Math.max(1024,Math.round(2048*this.q)));
    const l=this.felder.slice().sort((a,b)=>b.h-a.h); let x=0,y=0,zh=0;
    for(const f of l){ if(f.w>B) f.w=B; if(x+f.w>B){ x=0;y+=zh;zh=0; } f.x=x;f.y=y; x+=f.w; zh=Math.max(zh,f.h); } y+=zh;
    let np=this.pkt.reduce((s,e)=>s+e.n,0); const y0=y; this.H=y+Math.ceil(np/B)+1;
    const P=new Float32Array(np*3),N=new Float32Array(np*3),T=new Float32Array(np*2); let i=0;
    for(const e of this.pkt){ P.set(e.pos,i*3);N.set(e.nor,i*3); for(let k=0;k<e.n;k++,i++){ const tx=i%B,ty=y0+Math.floor(i/B); T[i*2]=tx;T[i*2+1]=ty; e.attr.array[k*2]=(tx+.5)/B; e.attr.array[k*2+1]=(ty+.5)/this.H; } e.attr.needsUpdate=true; e.pos=e.nor=null; }
    this.np=np; this.y0=y0;
    const opt={type:THREE.HalfFloatType,depthBuffer:false,stencilBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:false};
    this.acc=new THREE.WebGLRenderTarget(B,this.H,opt); this.aus=new THREE.WebGLRenderTarget(B,this.H,opt); this.anz.value=this.aus.texture;
    this.U={uGr:{value:new THREE.Vector2(B,this.H)},uPrim:{value:null},uEmis:{value:null},uN:{value:0},uNS:{value:0},uSpp:{value:1},uStart:{value:0},uBounce:{value:this.bounce},uAlpha:{value:1},uNSp:{value:3},uSpotP:{value:[0,1,2,3,4,5,6,7,8,9].map(()=>new THREE.Vector3())},uSpotD:{value:[0,1,2,3,4,5,6,7,8,9].map(()=>new THREE.Vector3())},uSpotC:{value:[0,1,2,3,4,5,6,7,8,9].map(()=>new THREE.Vector3())},uSpotK:{value:[0,1,2,3,4,5,6,7,8,9].map(()=>new THREE.Vector3(.70,.95,.34))},uHimmel:{value:new THREE.Vector3()},uHorizont:{value:new THREE.Vector3()},uGang:{value:new THREE.Vector3()},uTeppich:{value:new THREE.Vector3()},uLeucht:{value:1},uQ:{value:this.acc.texture},uS:{value:1.2}};
    const misch={transparent:true,depthTest:false,depthWrite:false,blending:THREE.CustomBlending,blendEquation:THREE.AddEquation,blendSrc:THREE.SrcAlphaFactor,blendDst:THREE.OneMinusSrcAlphaFactor};
    const mk=(v,f,o)=>new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,vertexShader:v,fragmentShader:f,uniforms:this.U,side:THREE.DoubleSide,...o}); const fest={depthTest:false,depthWrite:false,blending:THREE.NoBlending};
    const g=new THREE.InstancedBufferGeometry(); g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,1,0,1,1,0,0,1,1,0,1]),2)); g.instanceCount=l.length; g.boundingSphere=new THREE.Sphere(new THREE.Vector3(),1e4);
    const ia=(n,k,fn)=>{ const a=new Float32Array(l.length*k); l.forEach((f,j)=>a.set(fn(f),j*k)); g.setAttribute(n,new THREE.InstancedBufferAttribute(a,k)); };
    ia('rect',4,f=>[f.x,f.y,f.w,f.h]); ia('iO',3,f=>f.o.toArray()); ia('iU',3,f=>f.u.toArray()); ia('iV',3,f=>f.v.toArray()); ia('iDet',1,f=>[f.det]);
    const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.BufferAttribute(P,3)); pg.setAttribute('normal',new THREE.BufferAttribute(N,3)); pg.setAttribute('texel',new THREE.BufferAttribute(T,2));
    const ms=(geo,mat,pk)=>{ const m=pk?new THREE.Points(geo,mat):new THREE.Mesh(geo,mat); m.frustumCulled=false; const s=new THREE.Scene(); s.add(m); return s; };
    this.sF=ms(g,mk(VERT_FELD,FRAG,misch)); this.sP=ms(pg,mk(VERT_PKT,FRAG,misch),true); this.sFF=ms(g,mk(VERT_FELD,FRAG_FILTER,fest)); this.sPK=ms(pg,mk(VERT_PKT,FRAG_KOPIE,fest),true);
    this.cam=new THREE.Camera();
    for(const s of[this.sF,this.sP,this.sFF,this.sPK]) s.matrixAutoUpdate=false;
  }
  /* Atlas-Koordinate eines Feldes, s/t in 0…1 */
  uv(f,s,t){ return [(f.x+1.5+s*(f.w-3))/this.B,(f.y+1.5+t*(f.h-3))/this.H]; }
  neu(filter){
    const a=this.prims.filter(filter), gross=a.filter(p=>!p.klein), klein=a.filter(p=>p.klein), l=gross.concat(klein);
    const d=new Float32Array(Math.max(1,l.length)*12);
    l.forEach((p,i)=>{ d.set([p.c[0],p.c[1],p.c[2],p.art||0, p.h[0],p.h[1],p.h[2],p.ry?Math.sin(p.ry):0, p.alb[0],p.alb[1],p.alb[2],p.em===undefined?-1:p.em],i*12); });
    if(this.U.uPrim.value) this.U.uPrim.value.dispose();
    const t=new THREE.DataTexture(d,3,Math.max(1,l.length),THREE.RGBAFormat,THREE.FloatType); t.needsUpdate=true; this.U.uPrim.value=t; this.U.uN.value=gross.length; this.U.uNS.value=klein.length; this.n=0; this.sl=0;
  }
  get fertig(){ return this.n>=this.ziel; }
  /* rechnet m Streifen des Atlas weiter; ein Durchgang = alle Streifen */
  schritt(m){
    if(this.fertig) return false;
    const r=this.r, al=r.autoClear, rt=r.getRenderTarget(), sh=Math.ceil(this.H/this.streifen); r.autoClear=false; let durch=false;
    this.acc.scissorTest=false; r.setRenderTarget(this.acc); if(this.n===0&&this.sl===0){ r.setClearColor(0x000000,1); r.clear(); }
    this.U.uSpp.value=1;
    for(let i=0;i<m&&!this.fertig;i++){
      let k=1; while(m-i>=this.streifen&&this.sl===0&&k<this.streifen) k++;       // ganzer Durchgang am Stück
      this.acc.scissorTest=true; this.acc.scissor.set(0,this.sl*sh,this.B,sh*k); r.setRenderTarget(this.acc); this.U.uStart.value=this.n; this.U.uAlpha.value=1/(this.n+1);
      r.render(this.sF,this.cam); r.render(this.sP,this.cam); i+=k-1; this.sl+=k; if(this.sl>=this.streifen){ this.sl=0; this.n++; durch=true; }
    }
    this.acc.scissorTest=false;
    if(durch&&(this.n>=28||!this.gezeigt)&&(this.n%4===0||this.n<60||this.fertig)) this.zeigen();
    r.setRenderTarget(rt); r.autoClear=al; return durch;
  }
  zeigen(){ const r=this.r; this.gezeigt=true; this.U.uQ.value=this.acc.texture; this.U.uS.value=this.n<60?2.6:this.n<140?2.1:this.n<300?1.7:1.2; r.setRenderTarget(this.aus); r.render(this.sFF,this.cam); r.render(this.sPK,this.cam); }
  /* fertiges Licht: 8 Bit, Wurzel-kodiert, Höchstwert 4 */
  laden(t){
    const r=this.r, al=r.autoClear, rt=r.getRenderTarget(); t.flipY=false; t.generateMipmaps=false; t.minFilter=t.magFilter=THREE.NearestFilter; t.needsUpdate=true;
    if(!this.sD){ const m=new THREE.RawShaderMaterial({glslVersion:THREE.GLSL3,uniforms:{uD:{value:null}},depthTest:false,depthWrite:false,blending:THREE.NoBlending,vertexShader:'in vec3 position; void main(){ gl_Position=vec4(position.xy,0.,1.); }',fragmentShader:'precision highp float; uniform sampler2D uD; out vec4 aus; void main(){ vec3 c=texelFetch(uD,ivec2(gl_FragCoord.xy),0).rgb; aus=vec4(c*c*4.,1.); }'}); const me=new THREE.Mesh(new THREE.PlaneGeometry(2,2),m); me.frustumCulled=false; this.sD=new THREE.Scene(); this.sD.add(me); this.mD=m; }
    this.mD.uniforms.uD.value=t; r.autoClear=false; r.setRenderTarget(this.aus); r.render(this.sD,this.cam); r.setRenderTarget(rt); r.autoClear=al; t.dispose(); this.n=this.ziel; this.sl=0; this.gezeigt=true;
  }
  bild(){ const b=new Uint16Array(this.B*this.H*4), o=new Uint8ClampedArray(this.B*this.H*4); this.r.readRenderTargetPixels(this.aus,0,0,this.B,this.H,b); for(let i=0;i<b.length;i+=4){ for(let k=0;k<3;k++) o[i+k]=Math.sqrt(Math.min(4,THREE.DataUtils.fromHalfFloat(b[i+k]))/4)*255+.5; o[i+3]=255; } const c=document.createElement('canvas'); c.width=this.B; c.height=this.H; c.getContext('2d').putImageData(new ImageData(o,this.B,this.H),0,0); return {b:this.B,h:this.H,np:this.np,y0:this.y0,png:c.toDataURL('image/png')}; }
}

/* Standardmaterial, dessen Grundlicht aus dem Atlas kommt. modus 'f' Fläche, 'p' Eckpunkt */
export function mitLicht(mat,modus,licht,extra={}){
  mat.onBeforeCompile=sh=>{
    sh.uniforms.uLM=licht.anz; if(extra.uniforms) Object.assign(sh.uniforms,extra.uniforms);
    sh.vertexShader=(modus==='p'?'attribute vec2 aLM; uniform highp sampler2D uLM; varying vec3 vGI;\n':'attribute vec2 aLM; varying vec2 vLM;\n')+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+(modus==='p'?'vGI=textureLod(uLM,aLM,0.).rgb;':'vLM=aLM;'));
    let f=sh.fragmentShader.replace('#include <lights_fragment_maps>',`
      irradiance+=giE*PI;
      #if defined(USE_ENVMAP)
        radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*clamp(dot(giE,vec3(.3333))*1.5+.04,0.,1.1);
      #endif`).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+(extra.frag||''));
    f=f.replace('#include <color_fragment>','#include <color_fragment>\n vec3 giE='+(modus==='p'?'vGI':'texture2D(uLM,vLM).rgb')+';');
    sh.fragmentShader=(modus==='p'?'varying vec3 vGI;\n':'uniform highp sampler2D uLM; varying vec2 vLM;\n')+(extra.kopf||'')+f;
  };
  mat.customProgramCacheKey=()=>'gi'+modus+(extra.key||'');
  return mat;
}
