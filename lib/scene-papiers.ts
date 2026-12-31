/**
 * Un bureau de nuit : des feuilles volent sous une lampe, puis se rangent en pile quand on signe.
 * WebGL 2 sans bibliothèque. Les ombres sont calculées pour de vrai : chaque feuille est projetée sur le bureau
 * dans l'axe de la lampe, et son ombre s'adoucit avec la hauteur.
 */
const NB = 13;
const LAMPE = [-1.6, 6.2, 3.2] as const;

const COMMUN = `#version 300 es
precision highp float;
float alea(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float bruit(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(alea(i),alea(i+vec2(1,0)),f.x),mix(alea(i+vec2(0,1)),alea(i+vec2(1,1)),f.x),f.y);}
vec3 film(vec3 c){c=max(vec3(0),c);c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}
`;
const BUREAU_V = `#version 300 es
in vec2 p;uniform mat4 vp;out vec3 w;void main(){w=vec3(p.x*45.,0.,p.y*45.);gl_Position=vp*vec4(w,1.);}`;
const BUREAU_F = `${COMMUN}
in vec3 w;out vec4 o;uniform vec4 centre[${NB}];uniform vec4 axes[${NB}];uniform vec2 foyer;
void main(){
 vec2 q=w.xz;
 float fibre=bruit(q*vec2(190.,60.))*.5+bruit(q*vec2(55.,210.))*.5;
 float usure=bruit(q*1.3)*.6+bruit(q*4.7)*.4;
 vec3 base=mix(vec3(.012,.062,.047),vec3(.022,.098,.072),usure)*(.62+.76*fibre);
 vec3 l=vec3(${LAMPE.join(",")})-w;float d=length(l);
 float halo=smoothstep(6.6,.4,length((q-foyer)*vec2(.86,1.)));
 float lum=(l.y/d)*(.8+6.6*halo*halo)/(.35+d*.16);
 float ombre=1.;
 for(int i=0;i<${NB};i++){
  vec4 a=axes[i];float det=a.x*a.w-a.y*a.z;if(abs(det)<.02)continue;
  vec2 r=q-centre[i].xy;vec2 k=vec2(a.w*r.x-a.z*r.y,-a.y*r.x+a.x*r.y)/det;
  float s=.012+centre[i].z*.13;
  vec2 b=smoothstep(vec2(.5+s),vec2(.5-s),abs(k));
  ombre*=1.-b.x*b.y*mix(.9,.34,clamp(centre[i].z/3.2,0.,1.));
 }
 vec3 c=base*(vec3(1.25,.86,.5)*lum*ombre+vec3(.10,.17,.24)*.5*(.5+.5*ombre));
 c+=(alea(gl_FragCoord.xy)-.5)*.0016;
 o=vec4(film(c),1.);
}`;
const FEUILLE_V = `#version 300 es
in vec2 p;uniform mat4 vp,m;uniform vec3 pli;out vec3 w,n;out vec2 uv;
float h(vec2 a){return pli.x*(sin(a.x*2.6+pli.y)*.55+sin(a.y*2.1+a.x*1.4+pli.z)*.45);}
void main(){uv=vec2(p.x+.5,.5-p.y);vec2 a=vec2(p.x,p.y*1.414)*1.18;float e=.02;
 float z=h(a);vec3 nn=normalize(vec3(-(h(a+vec2(e,0))-z)/e,-(h(a+vec2(0,e))-z)/e,1.));
 vec4 g=m*vec4(a,z,1.);w=g.xyz;n=mat3(m)*nn;gl_Position=vp*g;}`;
const FEUILLE_F = `${COMMUN}
in vec3 w,n;in vec2 uv;out vec4 o;uniform sampler2D t;uniform vec3 oeil;uniform float net;
void main(){
 vec3 v=normalize(oeil-w);float dos=dot(n,v)<0.?1.:0.;vec3 N=normalize(n)*(dos>.5?-1.:1.);
 float flou=clamp(abs(length(oeil-w)-net)*.55-.35,0.,4.5);
 vec2 u=dos>.5?vec2(1.-uv.x,uv.y):uv;
 vec3 encre=textureLod(t,u,flou+max(0.,log2(max(length(dFdx(u*512.)),length(dFdy(u*724.)))))).rgb;
 encre=mix(encre,vec3(.86),dos*.9);
 vec3 papier=encre*(.965+.07*bruit(uv*vec2(310.,430.))-.035);
 vec3 l=vec3(${LAMPE.join(",")})-w;float d=length(l);l/=d;
 float face=dot(N,l);float att=1./(.42+d*d*.045);
 vec3 lampe=vec3(1.,.82,.58)*att;
 vec3 c=papier*(lampe*max(face,0.)*3.1+lampe*max(-face,0.)*1.5*vec3(1.,.86,.66)+vec3(.10,.17,.21)*(.55+.45*N.y)+vec3(.01,.05,.035)*max(-N.y,0.));
 float s=.004+flou*.011;vec2 b=smoothstep(vec2(0.),vec2(s),uv)*smoothstep(vec2(0.),vec2(s),1.-uv);
 c+=(alea(gl_FragCoord.xy)-.5)*.006;
 o=vec4(film(c),b.x*b.y);
}`;

type M4 = Float32Array;
function multiplier(a: M4, b: M4): M4 {
  const r = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + l]! * b[c * 4 + k]!;
    r[c * 4 + l] = s;
  }
  return r;
}
type V3 = [number, number, number];
const sous = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const point = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = (a: V3): V3 => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };

function camera(oeil: V3, cible: V3, champ: number, ratio: number): M4 {
  const z = unite(sous(oeil, cible));
  const x = unite(croix([0, 1, 0], z));
  const y = croix(z, x);
  const vue = new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -point(x, oeil), -point(y, oeil), -point(z, oeil), 1]);
  const f = 1 / Math.tan((champ * Math.PI) / 360);
  const pr = 0.1, lo = 60;
  return multiplier(new Float32Array([f / ratio, 0, 0, 0, 0, f, 0, 0, 0, 0, (lo + pr) / (pr - lo), -1, 0, 0, (2 * lo * pr) / (pr - lo), 0]), vue);
}

type Q = [number, number, number, number];
function rotation(ax: number, ay: number, az: number): Q {
  const [a, b, c] = [Math.cos(ax / 2), Math.cos(ay / 2), Math.cos(az / 2)];
  const [d, e, f] = [Math.sin(ax / 2), Math.sin(ay / 2), Math.sin(az / 2)];
  return [d * b * c + a * e * f, a * e * c - d * b * f, a * b * f + d * e * c, a * b * c - d * e * f];
}
function entre(p: Q, q: Q, t: number): Q {
  const s = p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3] < 0 ? -1 : 1;
  const r = p.map((v, i) => v * (1 - t) + s * q[i]! * t) as Q;
  const n = Math.hypot(...r);
  return r.map((v) => v / n) as Q;
}
function matrice(q: Q, p: V3): M4 {
  const [x, y, z, w] = q;
  return new Float32Array([
    1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
    2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0,
    2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, ...p, 1]);
}

/** Quatre documents inventés, dessinés une fois. */
function document_(genre: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 724;
  const g = c.getContext("2d")!;
  g.fillStyle = "#eceae4"; g.fillRect(0, 0, 512, 724);
  const titres = ["Facture F-2042", "Devis D-318", "Relance", "Planning"];
  const noms = ["Maison Verrières", "Copropriété Les Tilleuls", "Boulangerie Fournil Clair", "Semaine du 11 janvier"];
  g.fillStyle = "#1a1d22"; g.font = "600 40px Georgia, serif"; g.fillText(titres[genre]!, 44, 92);
  g.font = "19px Arial, sans-serif"; g.fillStyle = "#3f454d"; g.fillText(noms[genre]!, 44, 128);
  g.strokeStyle = "#8d939a"; g.lineWidth = 1.5;
  const barre = (x: number, y: number, l: number, h = 7) => { g.fillStyle = "#7f858c"; g.fillRect(x, y, l, h); };
  if (genre < 2) {
    for (let i = 0; i < 8; i++) {
      const y = 196 + i * 42;
      g.beginPath(); g.moveTo(44, y + 24); g.lineTo(468, y + 24); g.stroke();
      barre(44, y, 120 + ((i * 53) % 110)); barre(330, y, 34); barre(410, y, 58);
    }
    g.fillStyle = "#1a1d22"; g.font = "600 25px Arial"; g.textAlign = "right"; g.fillText(genre ? "48 200,00 €" : "1 890,00 €", 468, 584);
  } else if (genre === 2) {
    for (let i = 0; i < 11; i++) if (i % 4 !== 3) barre(44, 190 + i * 32, 300 + ((i * 71) % 124));
  } else {
    for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(44 + i * 84.8, 180); g.lineTo(44 + i * 84.8, 600); g.stroke(); }
    for (let i = 0; i <= 7; i++) { g.beginPath(); g.moveTo(44, 180 + i * 60); g.lineTo(468, 180 + i * 60); g.stroke(); }
    g.fillStyle = "#9db7ab"; for (const [a, b] of [[0, 1], [1, 3], [2, 2], [4, 4], [3, 0]] as const) g.fillRect(48 + a * 84.8, 184 + b * 60, 77, 52);
  }
  g.textAlign = "left"; barre(44, 664, 150, 5); g.beginPath(); g.moveTo(300, 668); g.lineTo(468, 668); g.stroke();
  return c;
}

const hasard = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
const doux = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * x * (x * (x * 6 - 15) + 10); };

export interface Scene { ranger(oui: boolean): void; arreter(): void }

export function lancerScene(toile: HTMLCanvasElement, calme: boolean): Scene | null {
  const gl = toile.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (!gl) return null;

  const programme = (v: string, f: string) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const) {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "shader");
    return p;
  };
  let bureau: WebGLProgram, papier: WebGLProgram;
  try { bureau = programme(BUREAU_V, BUREAU_F); papier = programme(FEUILLE_V, FEUILLE_F); } catch (e) { if (!gl.isContextLost()) console.warn(e); return null; }
  const u = (p: WebGLProgram, n: string) => gl.getUniformLocation(p, n);
  const ub = { vp: u(bureau, "vp"), centre: u(bureau, "centre"), axes: u(bureau, "axes"), foyer: u(bureau, "foyer") };
  const up = { vp: u(papier, "vp"), m: u(papier, "m"), pli: u(papier, "pli"), oeil: u(papier, "oeil"), net: u(papier, "net") };

  const maillage = (pts: number[]) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return { vao, n: pts.length / 2 };
  };
  const plan = maillage([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
  const pts: number[] = [];
  const CX = 14, CY = 18;
  for (let i = 0; i < CX; i++) for (let j = 0; j < CY; j++) {
    const [a, b, c, d] = [i / CX - 0.5, (i + 1) / CX - 0.5, j / CY - 0.5, (j + 1) / CY - 0.5];
    pts.push(a, c, b, c, a, d, a, d, b, c, b, d);
  }
  const grille = maillage(pts);
  const textures = [0, 1, 2, 3].map((k) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, document_(k));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  });

  let ordre = 0, but = 0, avant = 0, temps = 0, image = 0, visible = true, perdu = false;
  let souris: [number, number] = [0, 0], suivi: [number, number] = [0, 0];

  const dessiner = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const [l, h] = [Math.round(toile.clientWidth * dpr), Math.round(toile.clientHeight * dpr)];
    if (!l || !h) return;
    if (toile.width !== l || toile.height !== h) { toile.width = l; toile.height = h; }
    gl.viewport(0, 0, l, h);
    const ratio = l / h;
    const etroit = ratio < 0.95;
    const oeil: V3 = [suivi[0] * 0.35, 5.1 - suivi[1] * 0.2, etroit ? 8.4 : 6.6];
    const vp = camera(oeil, [0, etroit ? 0.1 : 0.35, 0], etroit ? 46 : 38, ratio);

    const poses = Array.from({ length: NB }, (_, i) => {
      const a = (k: number) => hasard(i + 1, k);
      const cote = etroit ? 1.7 : 4.6;
      const vol: V3 = [
        // À droite du texte sur grand écran ; deux feuilles seulement passent derrière lui, au fond.
        (etroit ? ((i * 0.618 + 0.13) % 1) * 2 - 1 : ((i * 0.618 + 0.13) % 1) * 1.02 - (i % 6 === 0 ? 0.85 : 0.06)) * cote + Math.sin(temps * (0.12 + a(2) * 0.1) + a(3) * 6) * 0.3,
        (etroit ? 0.3 : 0.7) + a(4) * (etroit ? 1.6 : 2.5) + Math.sin(temps * (0.25 + a(5) * 0.2) + a(6) * 6) * 0.2,
        (etroit ? -4.6 : i % 6 === 0 ? -4.2 : -2.7) + a(7) * (etroit ? 3.4 : i % 6 === 0 ? 0.8 : 4.6) + Math.cos(temps * 0.14 + a(8) * 6) * 0.25];
      const qv = rotation(-1.25 + (a(9) - 0.5) * 1.7 + Math.sin(temps * 0.22 + i) * 0.2, (a(10) - 0.5) * 1.5 + Math.sin(temps * 0.17 + i * 2) * 0.22, (a(11) - 0.5) * 2.4);
      // Rangées : une seule pile, nette, dans la lumière
      const pose: V3 = [(etroit ? 0.1 : 0.85) + (a(12) - 0.5) * 0.06, 0.012 + i * 0.012, (etroit ? 3.9 : 1.15) + (a(13) - 0.5) * 0.06];
      const qp = rotation(-Math.PI / 2, 0, 0.16 + (a(14) - 0.5) * 0.07);
      const t = doux(ordre * 1.55 - (i / NB) * 0.55);
      const p: V3 = [vol[0] + (pose[0] - vol[0]) * t, vol[1] + (pose[1] - vol[1]) * t + Math.sin(t * Math.PI) * 0.35, vol[2] + (pose[2] - vol[2]) * t];
      return { i, p, m: matrice(entre(qv, qp, t), p), pli: [(0.05 + a(15) * 0.09) * (1 - t) + 0.001, temps * 0.55 + i, temps * 0.4 + i * 2] as V3 };
    });

    const centre = new Float32Array(NB * 4), axes = new Float32Array(NB * 4);
    poses.forEach(({ p, m }, i) => {
      const proj = (x: number, y: number, z: number): [number, number] => {
        const k = LAMPE[1] / Math.max(LAMPE[1] - y, 0.5);
        return [LAMPE[0] + (x - LAMPE[0]) * k, LAMPE[2] + (z - LAMPE[2]) * k];
      };
      const c = proj(...p);
      const ax = proj(p[0] + m[0]! * 0.59, p[1] + m[1]! * 0.59, p[2] + m[2]! * 0.59);
      const ay = proj(p[0] + m[4]! * 0.834, p[1] + m[5]! * 0.834, p[2] + m[6]! * 0.834);
      centre.set([c[0], c[1], p[1], 0], i * 4);
      axes.set([(ax[0] - c[0]) * 2, (ax[1] - c[1]) * 2, (ay[0] - c[0]) * 2, (ay[1] - c[1]) * 2], i * 4);
    });

    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0.01, 0.03, 0.025, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(bureau);
    gl.uniformMatrix4fv(ub.vp, false, vp); gl.uniform4fv(ub.centre, centre); gl.uniform4fv(ub.axes, axes);
    gl.uniform2f(ub.foyer, etroit ? 0 : 1.1, etroit ? 1 : 0.3);
    gl.bindVertexArray(plan.vao); gl.drawArrays(gl.TRIANGLES, 0, plan.n);

    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(papier);
    gl.uniformMatrix4fv(up.vp, false, vp); gl.uniform3fv(up.oeil, oeil); gl.uniform1f(up.net, etroit ? 9.2 : 7.4);
    gl.bindVertexArray(grille.vao);
    const loin = (p: V3) => Math.hypot(...sous(p, oeil));
    poses.sort((a, b) => loin(b.p) - loin(a.p) || a.i - b.i);
    if (ordre > 0.98) poses.sort((a, b) => a.p[1] - b.p[1]);
    for (const s of poses) {
      gl.bindTexture(gl.TEXTURE_2D, textures[s.i % 4]!);
      gl.uniformMatrix4fv(up.m, false, s.m); gl.uniform3fv(up.pli, s.pli);
      gl.drawArrays(gl.TRIANGLES, 0, grille.n);
    }
  };

  const boucle = (t: number) => {
    image = 0;
    const dt = Math.min((t - avant) / 1000, 0.05);
    avant = t;
    temps += dt * (1 - ordre * 0.85);
    ordre += Math.sign(but - ordre) * Math.min(Math.abs(but - ordre), dt / 1.7);
    suivi = [suivi[0] + (souris[0] - suivi[0]) * Math.min(dt * 2.5, 1), suivi[1] + (souris[1] - suivi[1]) * Math.min(dt * 2.5, 1)];
    dessiner();
    relancer();
  };
  const relancer = () => { if (!image && visible && !perdu && !calme && !document.hidden) image = requestAnimationFrame(boucle); };
  const reprendre = () => { avant = performance.now(); relancer(); };
  const surSouris = (e: globalThis.PointerEvent) => { if (e.pointerType === "mouse") souris = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; };
  const surPerte = (e: Event) => { e.preventDefault(); perdu = true; cancelAnimationFrame(image); image = 0; toile.hidden = true; };
  const vue = new IntersectionObserver(([e]) => { visible = !!e?.isIntersecting; if (visible) reprendre(); else { cancelAnimationFrame(image); image = 0; } });
  const taille = new ResizeObserver(() => { if (!perdu) dessiner(); });

  temps = 3;
  dessiner();
  vue.observe(toile); taille.observe(toile);
  document.addEventListener("visibilitychange", reprendre);
  window.addEventListener("pointermove", surSouris, { passive: true });
  toile.addEventListener("webglcontextlost", surPerte);
  return {
    ranger(oui) { but = oui ? 1 : 0; if (calme) { ordre = but; if (!perdu) dessiner(); } else reprendre(); },
    arreter() {
      visible = false; cancelAnimationFrame(image); vue.disconnect(); taille.disconnect();
      document.removeEventListener("visibilitychange", reprendre);
      window.removeEventListener("pointermove", surSouris);
      toile.removeEventListener("webglcontextlost", surPerte);
      textures.forEach((t) => gl.deleteTexture(t)); gl.deleteProgram(bureau); gl.deleteProgram(papier);
    },
  };
}
