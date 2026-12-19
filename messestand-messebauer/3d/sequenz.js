/* ================================================================
   SEITENSCREENS (links und rechts an der Stoffwand, Bildfläche 0,70 × 0,90 m):
   die ruhige Sequenz aus V2, neu gesetzt für das Format 0,70 : 0,90.
   Eine Logik für zwei Orte: screen-seite.html (der echte Screen)
   und die Canvas-Texturen im 3D-Stand. Marken-Elemente nur als
   Originaldateien aus dem Brand-Hub, Satz im Goldenen Schnitt.
   ================================================================ */
export const FORMAT=.70/.90;                               // Breite : Höhe
export const TAKT={ein:2.5, steht:5, aus:2.5, pause:1};      // Sekunden, Tafel 1 bis 3
/* Tafel 4 ist das Outro aus dem Logotanz (wie auf Screen 1): SANNIS_Logotanz-meta.mp4 von 11,845 bis 22,03 s,
   stumm, auf 0,70 : 0,90 beschnitten (1080 × 1388 ab y = 270, mittig: Logo und URL-Frame bleiben ganz im Bild). Sein Grund ist dunkler als das Violett, deshalb weich ein- und ausblenden */
export const OUTRO={dauer:10.21, ein:1.0, aus:1.5};
const TAFEL=TAKT.ein+TAKT.steht+TAKT.aus;
const LANG=[TAFEL,TAFEL,TAFEL,OUTRO.dauer], START=LANG.reduce((a,l,i)=>(a.push(i?a[i-1]+LANG[i-1]+TAKT.pause:0),a),[]);
export const TAFELN=4, ZYKLUS=START[3]+OUTRO.dauer+TAKT.pause;   // 44,21 s, dann von vorn

export const FARBE={grund:'#3D2667', schrift:'#FAFBFF'};
export const SCHRIFT='"SANNIS Display"';
/* sichtbare Fläche der Originaldateien (Pixel in der Datei: x0, y0, x1, y1) */
export const DATEI={
  omega:{rahmen:[429,429,4107,4107]},            // SANNIS_Omega3_Label_white.png
};
/* Satzspiegel in Millimetern auf 700 × 900, neu gerechnet (nicht skaliert):
   Rand R = 34 (Fibonacci, wie 55 auf 1100 rund 5 % der Breite), Innenhöhe 832,
   Goldlinien 34 + 832 × 0,382 = 352 und 34 + 832 × 0,618 = 548, Mittelachse 350.
   Typo wie Runde 2: AGG Pro Bold, Versalien, +40, Zeilenabstand 1,05, eine Größe auf Tafel 1 bis 3.
   Größe 81: vier Zeilen passen zwischen Rand und obere Goldlinie (Versalhöhe LOVE ab y = 41 ≥ R),
   LEBENSFREUDE bleibt innerhalb der Innenbreite 632. Label 214 (337 × 0,70/1,10 ≈ 214), Mitte auf der
   unteren Goldlinie, Luft GENUSS-Grundlinie bis Label 89 (Fibonacci). */
export const MASS={b:700,h:900,R:34,goldO:352,goldU:548,mitte:350,px:81,zeile:1.05,
  t1:{z:['LOVE','LIFE','AND','SHINE'],grund:[97,182,267,352]},
  t2:{z:['LEBENSFREUDE','MADE IN','AUSTRIA'],grund:[182,267,352]},
  t3:{grund:352,label:214,labelY:548}};
/* Versatz der beiden Seitenscreens: eine halbe Tafel (5,5 s) plus eine ganze Tafel (11 s) = 16,5 s.
   Mit nur 5,5 s stünde rechts für rund 2 s dieselbe Tafel wie links (rechts blendet ein, während links noch steht).
   Mit 16,5 s wechseln die Seiten weiter versetzt, zeigen aber nie dieselbe Tafel zur selben Zeit */
export const VERSATZ=1.5*(TAKT.ein+TAKT.steht+TAKT.aus+TAKT.pause);
const VOR={L:.072,S:.025,A:.009};                  // Vorbreite der Anfangsbuchstaben in em, falls die Messung fehlt

const weich=t=>t<=0?0:t>=1?1:t*t*(3-2*t);

/* Welche Tafel steht zur Zeit t (Sekunden) und wie sichtbar. Nur Alpha: nichts skaliert, nichts fährt */
export function zustand(t,ruhig){
  const z=((t%ZYKLUS)+ZYKLUS)%ZYKLUS; let nr=3; while(nr>0&&z<START[nr]) nr--; const s=z-START[nr], L=LANG[nr];
  if(s>=L) return {nr:-1,a:0,s};                                // 1 s reines Violett
  if(ruhig) return {nr,a:1,s};                                  // harte Wechsel
  const ein=nr===3?OUTRO.ein:TAKT.ein, aus=nr===3?OUTRO.aus:TAKT.aus;
  const a=s<ein?weich(s/ein):s>L-aus?weich((L-s)/aus):1;
  return {nr,a,s};
}
/* Ändert sich das Bild gerade? Das Outro läuft als Film, Halten und Pause brauchen kein neues Bild */
export function bewegt(t,ruhig){ const q=zustand(t,ruhig); return !ruhig&&(q.nr===3||(q.nr>=0&&(q.s<TAKT.ein||q.s>TAKT.ein+TAKT.steht))); }
/* Sekunde im Outro-Film zur Zeit t, sonst null */
export function outroZeit(t,ruhig){ const q=zustand(t,ruhig); return q.nr===3?Math.min(q.s,OUTRO.dauer-.04):null; }

/* Versalien, Laufweite +40 über letterSpacing, ein fillText je Zeile (Kerning bleibt) */
const LS=typeof CanvasRenderingContext2D!=='undefined'&&'letterSpacing' in CanvasRenderingContext2D.prototype;
function schrift(x,px){ x.font=`700 ${px}px ${SCHRIFT}`; if(LS) x.letterSpacing=`${(.04*px).toFixed(3)}px`; }
function setze(x,text,px,xl,y){            // linke Tinte bündig auf xl
  if(LS){ const m=x.measureText(text), v=Number.isFinite(m.actualBoundingBoxLeft)?-m.actualBoundingBoxLeft:(VOR[text[0]]||0)*px; x.fillText(text,xl-v,y); return; }
  const sp=.04*px; let p=xl-(VOR[text[0]]||0)*px; for(const c of text){ x.fillText(c,p,y); p+=x.measureText(c).width+sp; }
}
function tinte(x,text,px){                 // Tintenbreite und linke Vorbreite einer Zeile
  if(LS){ const m=x.measureText(text); return {l:-m.actualBoundingBoxLeft,r:m.actualBoundingBoxRight}; }
  const sp=.04*px; let b=0; for(const c of text) b+=x.measureText(c).width+sp; return {l:(VOR[text[0]]||0)*px,r:b-sp};
}
function bild(x,img,r,dx,dy,dw,dh){ const [x0,y0,x1,y1]=r; x.drawImage(img,x0,y0,x1-x0,y1-y0,dx,dy,dw,dh===undefined?dw*(y1-y0)/(x1-x0):dh); }

/* Raster für Aufrufer: Rand und Goldlinien in Pixeln */
export function raster(W,H){ const k=W/MASS.b; return {k,R:MASS.R*k,gold:MASS.goldO*k,goldU:MASS.goldU*k}; }

/* zeichnet die Sequenz zur Zeit t auf einen 2D-Kontext W × H (Seitenverhältnis 1,10 : 1,50) */
export function zeichne(x,W,H,t,bilder,ruhig){
  const q=zustand(t,ruhig), k=W/MASS.b, M=MASS;
  x.save(); x.globalAlpha=1; x.fillStyle=FARBE.grund; x.fillRect(0,0,W,H);
  if(q.nr<0||q.a<=0){ x.restore(); return q; }
  x.globalAlpha=q.a; x.fillStyle=FARBE.schrift; x.textBaseline='alphabetic'; x.textAlign='left';
  const px=M.px*k; schrift(x,px);
  if(q.nr===0){        /* 1 · LOVE LIFE AND SHINE, linksbündig, letzte Grundlinie auf der oberen Goldlinie */
    M.t1.z.forEach((w,i)=>setze(x,w,px,M.R*k,M.t1.grund[i]*k));
  } else if(q.nr===1){ /* 2 · LEBENSFREUDE MADE IN AUSTRIA, ohne Logo */
    M.t2.z.forEach((w,i)=>setze(x,w,px,M.R*k,M.t2.grund[i]*k));
  } else if(q.nr===2){ /* 3 · GENUSS mittig auf der Goldlinie, Omega-3-Label mittig auf der unteren Goldlinie */
    const m=tinte(x,'GENUSS',px), xl=M.mitte*k-(m.r+m.l)/2;
    if(LS) x.fillText('GENUSS',xl,M.t3.grund*k); else setze(x,'GENUSS',px,xl+m.l,M.t3.grund*k);
    const d=M.t3.label*k; if(bilder.omega) bild(x,bilder.omega,DATEI.omega.rahmen,M.mitte*k-d/2,M.t3.labelY*k-d/2,d,d);
  } else {             /* 4 · Outro aus dem Logotanz: Film (bei reduzierter Bewegung das Standbild), vollflächig */
    const f=ruhig?bilder.outroStill:(bilder.outro&&bilder.outro.readyState>=2?bilder.outro:bilder.outroStill);
    if(f) x.drawImage(f,0,0,W,H);
  }
  x.restore(); return q;
}
