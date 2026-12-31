import type { Point } from "../trace";
import { versChemin } from "../trace";
import { type Encre, PAR_SOMMET, auCadre, ruban } from "./encre";
import { regard, voeu } from "./etat";
import { type M4, Programme, fois, inverser, ortho, perspective, poser, regarder, tourner, unite } from "./gl";
import * as N from "./nuanceurs";
import { ARRET, FILE, FILM, type Heure, INTACT, MODIFIE, PAGES, RANGE, REPOS, TEMPETE, TENUES, type Vue, entreHeures, entreVues, lumiere, moment } from "./plans";

const FEUILLES = 296, RAYON_OMBRE = 74, COTE_OMBRE = 2048;
const VERS_SOLEIL = unite([-0.62, 0.5, -0.34]), VERS_LAMPE = unite([-20, 54, 11]);
const rad = Math.PI / 180;
/** Le stylo penché comme dans une main droite. Son repère : la pointe à l'origine, le corps vers le haut. */
const PENCHE = fois(fois(tourner("y", -24 * rad), tourner("z", 33 * rad)), fois(tourner("x", -12 * rad), tourner("y", Math.PI)));
const borne = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lisse = (t: number) => t * t * (3 - 2 * t);

interface Forme { vao: WebGLVertexArrayObject; n: number; ech: number }

/** Suit la courbe d'un chemin SVG ; le navigateur sait déjà le faire. */
function points(d: string): Point[] {
  const c = document.createElementNS("http://www.w3.org/2000/svg", "path"), sortie: Point[] = [];
  for (const morceau of d.split(/(?=M)/)) {
    c.setAttribute("d", morceau);
    const l = c.getTotalLength(), n = Math.max(1, Math.min(900, Math.ceil(l / 1.1)));
    for (let i = 0; i <= n; i++) { const p = c.getPointAtLength((l * i) / n); sortie.push([p.x, p.y]); }
  }
  return sortie;
}
/** Une pièce tournée : le profil (hauteur, rayon, matière) fait un tour complet. */
function tour(profil: [number, number, number][], n = 64) {
  const v: number[] = [], m: number[] = [], no: number[] = [], ind: number[] = [];
  for (let i = 0; i < profil.length - 1; i++) {
    const [y0, r0, mat] = profil[i]!, [y1, r1] = profil[i + 1]!, l = Math.hypot(y1 - y0, r1 - r0) || 1, base = v.length / 3;
    for (let k = 0; k <= n; k++) { const c = Math.cos((k / n) * 6.28319), s = Math.sin((k / n) * 6.28319); for (const [y, r] of [[y0, r0], [y1, r1]] as const) { v.push(r * c, y, r * s); m.push(mat); no.push(((y1 - y0) / l) * c, (r0 - r1) / l, ((y1 - y0) / l) * s); } }
    for (let k = 0; k < n; k++) { const a = base + k * 2; ind.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  return { v: new Float32Array(v), m: new Float32Array(m), no: new Float32Array(no), ind: new Uint32Array(ind) };
}

export async function lever(toile: HTMLCanvasElement, calme: boolean, pret: () => void): Promise<() => void> {
  const gl = toile.getContext("webgl2", { antialias: false, alpha: false, depth: false, powerPreference: "high-performance" })!;
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) throw new Error("carte graphique insuffisante");
  const parallele = gl.getExtension("KHR_parallel_shader_compile"), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const P = (v: string, f: string) => new Programme(gl, v, f);
  const pr = {
    ville: P(N.VILLE_V, N.VILLE_F), sol: P(N.SOL_V, N.SOL_F), objet: P(N.OBJET_V, N.OBJET_F), encre: P(N.ENCRE_V, N.ENCRE_F), feuille: P(N.FEUILLE_V, N.FEUILLE_F), tours: P(N.TOUR_V, N.TOUR_F),
    ciel: P(N.CIEL_V, N.CIEL_F), poussiere: P(N.POUSSIERE_V, N.POUSSIERE_F), flou: P(N.CIEL_V, N.FLOU_F), champ: P(N.CIEL_V, N.CHAMP_F), fin: P(N.CIEL_V, N.FIN_F),
    oObjet: P(N.OBJET_V, N.OMBRE_F), oFeuille: P(N.FEUILLE_V, N.OMBRE_F), oTours: P(N.TOUR_V, N.OMBRE_F),
  };

  const lire = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(u); return r; };
  const forme_ = async (u: string) => new Response((await lire(u)).body!.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  const image = async (u: string) => createImageBitmap(await (await lire(u)).blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  await document.fonts.ready;
  const [bVille, bStylo, iVille, iSol, iPano] = await Promise.all([
    forme_("/monde/ville.bin.gz"), forme_("/monde/stylo.bin.gz"), image("/monde/ville.avif"), image("/monde/sol.avif"), image("/monde/pano.webp"),
  ]);
  for (let i = 0; i < 200 && !Object.values(pr).every((p) => p.pret(parallele)); i++) await new Promise((r) => setTimeout(r, 16));

  const tampon = (cible: number, d: AllowSharedBufferSource) => { const b = gl.createBuffer(); gl.bindBuffer(cible, b); gl.bufferData(cible, d, gl.STATIC_DRAW); return b; };
  const attribut = (l: number, n: number, type: number, norme: boolean, d: AllowSharedBufferSource) => { tampon(gl.ARRAY_BUFFER, d); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, type, norme, 0, 0); };
  const nouveau = () => { const v = gl.createVertexArray(); gl.bindVertexArray(v); return v; };
  function charger(b: ArrayBuffer, normales: boolean): Forme {
    const e = new DataView(b), s = e.getUint32(0, true), n = e.getUint32(4, true), ech = e.getFloat32(8, true), vao = nouveau();
    let o = 12;
    attribut(0, 3, gl.SHORT, true, new Int16Array(b, o, s * 3)); o += s * 6;
    attribut(1, 1, gl.UNSIGNED_BYTE, false, new Uint8Array(b, o, s)); o += s; o += (4 - ((s * 7) % 4)) % 4;
    if (normales) { attribut(2, 3, gl.SHORT, true, new Int16Array(b, o, s * 3)); o += s * 6; o += (4 - ((s * 6) % 4)) % 4; } else { attribut(2, 2, gl.UNSIGNED_SHORT, true, new Uint16Array(b, o, s * 2)); o += s * 4; }
    tampon(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b, o, n));
    return { vao, n, ech };
  }
  const ville = charger(bVille, false), stylo = charger(bStylo, true);
  const sol = nouveau(); attribut(0, 2, gl.FLOAT, false, new Float32Array([-1, -1, -1, 1, 1, -1, 1, 1]));
  const cachet = (() => {
    const t = tour([[0, 0, 3], [0, 8.1, 3], [0.7, 8.1, 3], [0.7, 8.9, 0], [1, 9.1, 0], [2.5, 9.1, 0], [2.9, 8.8, 0], [2.9, 8.2, 2], [3.6, 7.9, 2], [5, 5.6, 2], [6.6, 3.5, 2], [9, 2.5, 2], [11, 2.35, 0], [11.1, 2.75, 0], [11.8, 2.8, 0], [11.9, 2.4, 2], [13.2, 2.9, 2], [15.4, 4, 2], [17.6, 4.6, 2], [19.8, 4.45, 2], [21.6, 3.5, 2], [22.6, 2, 2], [23, 0, 2]]), vao = nouveau();
    attribut(0, 3, gl.FLOAT, false, t.v); attribut(1, 1, gl.FLOAT, false, t.m); attribut(2, 3, gl.FLOAT, false, t.no); tampon(gl.ELEMENT_ARRAY_BUFFER, t.ind);
    return { vao, n: t.ind.length, ech: 1 };
  })();
  const feuille = (() => {
    const v: number[] = [], ind: number[] = [], X = 6, Y = 8, vao = nouveau();
    for (let y = 0; y <= Y; y++) for (let x = 0; x <= X; x++) v.push((x / X) * 2 - 1, (y / Y) * 2 - 1);
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const a = y * (X + 1) + x; ind.push(a, a + X + 1, a + 1, a + 1, a + X + 1, a + X + 2); }
    attribut(0, 2, gl.FLOAT, false, new Float32Array(v)); tampon(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ind));
    return { vao, n: ind.length };
  })();
  const cube = (() => {
    const v: number[] = [];
    for (const [a, b, c] of [[0, 1, 2], [1, 2, 0], [2, 0, 1]] as const) for (const s of [-0.5, 0.5]) for (const [p, q] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const) { const t = [0, 0, 0]; t[a] = s * 2 * (a === 1 ? 0.5 : 1); t[b] = p * (b === 1 ? 0.5 : 1); t[c] = q * (c === 1 ? 0.5 : 1); v.push(...t); }
    const vao = nouveau(); attribut(0, 3, gl.FLOAT, false, new Float32Array(v)); return { vao, n: v.length / 3 };
  })();
  const vide = gl.createVertexArray();
  const encre = { vao: nouveau(), v: gl.createBuffer(), i: gl.createBuffer(), n: 0 };
  gl.bindBuffer(gl.ARRAY_BUFFER, encre.v);
  ([[0, 3, 0], [1, 3, 12], [2, 2, 24]] as const).forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, PAR_SOMMET * 4, o); });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, encre.i);
  gl.bindVertexArray(null);

  const texture = (s: TexImageSource, nette = false, mips = true) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, s);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    if (mips) { gl.generateMipmap(gl.TEXTURE_2D); if (nette) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 1); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  };
  const tVille = texture(iVille, true), tSol = texture(iSol), tPano = texture(iPano), tForm = texture(formulaire()), tCachet = texture(rond());
  gl.bindTexture(gl.TEXTURE_2D, tPano); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  const rien = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, rien); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);

  const tOmbre = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tOmbre);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, COTE_OMBRE, COTE_OMBRE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
  const fOmbre = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fOmbre); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tOmbre, 0);

  // Les cibles : la scène lissée, puis l'image et ses versions de plus en plus floues.
  interface Cible { t: WebGLTexture; f: WebGLFramebuffer; l: number; h: number }
  let L = 0, H = 0, finesse = 1, cibles: Cible[] = [], msaa: { f: WebGLFramebuffer; r: WebGLRenderbuffer[] } | null = null;
  function tailler() {
    const dpr = Math.min(devicePixelRatio || 1, 2) * finesse, l = Math.max(2, Math.round(toile.clientWidth * dpr)), h = Math.max(2, Math.round(toile.clientHeight * dpr));
    if (l === L && h === H) return;
    L = l; H = h; toile.width = l; toile.height = h;
    cibles.forEach((c) => { gl.deleteTexture(c.t); gl.deleteFramebuffer(c.f); });
    if (msaa) { msaa.r.forEach((r) => gl.deleteRenderbuffer(r)); gl.deleteFramebuffer(msaa.f); }
    cibles = [1, 2, 4, 8, 16].map((d) => {
      const c = { t: gl.createTexture(), f: gl.createFramebuffer(), l: Math.max(1, Math.ceil(l / d)), h: Math.max(1, Math.ceil(h / d)) };
      gl.bindTexture(gl.TEXTURE_2D, c.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, c.l, c.h);
      for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
      for (const w of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, w, gl.LINEAR);
      gl.bindFramebuffer(gl.FRAMEBUFFER, c.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c.t, 0);
      return c;
    });
    const n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES) as number), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    msaa = { f, r: ([[gl.RGBA16F, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]] as const).map(([fmt, a]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, l, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, r); return r; }) };
  }

  // Ce qui bouge.
  let ruban_: Encre = ruban([]), encreVue = -1, trace = 0, vise = 0, lignesEcrites = 0;
  let plan = voeu.plan, depart: Vue | null = null, heureDepart: Heure | null = null, voyage = 1, vuePosee: Vue | null = null, heurePosee: Heure | null = null;
  let f0 = REPOS, f1 = REPOS, mel = 1, horloge = 0, allure = 1, temps = 0, coups = voeu.coups, faites = voeu.faites, secousse = 0;
  let tampon_ = 0, sceau = 0, onde = 0, casse = 0, alerte = 0, leve = 0, voile = calme ? 1 : 0, souris = [0, 0], main = [0, 0], tremble = 0;
  const tours = new Float32Array(12);
  let inv: M4 = new Float32Array(16), oeil: number[] = [0, 0, 0];

  function relireEncre() {
    if (encreVue === voeu.encre) return;
    const premiere = encreVue < 0;
    encreVue = voeu.encre;
    const chemins = voeu.traits ? voeu.traits.filter((t) => t.length > 1).map(versChemin) : voeu.chemins;
    ruban_ = ruban(chemins.flatMap((c) => c.split(/(?=M)/)).map(points));
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, encre.v); gl.bufferData(gl.ARRAY_BUFFER, ruban_.sommets, gl.DYNAMIC_DRAW);
    gl.bindVertexArray(encre.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, encre.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ruban_.indices, gl.DYNAMIC_DRAW); gl.bindVertexArray(null);
    encre.n = ruban_.indices.length;
    vise = ruban_.longueur;
    trace = voeu.anime && !calme ? (premiere ? vise * 0.45 : 0) : vise;
  }
  const pointe = () => (voeu.traits && !ruban_.longueur ? { x: -14, z: 4, haut: 2.6 } : ruban_.pointe(trace));

  function vouloir(): { vue: Vue; heure: Heure; feuilles: number; tenu: number } {
    const haute = L / H < 0.9 ? 1 : 0;
    if (plan === "film") { const m = moment(voeu.film), a = FILM[m.a]!, b = FILM[m.b]!; return { vue: entreVues(a.vues[haute], b.vues[haute], m.f), heure: entreHeures(a.heure, b.heure, m.f), feuilles: FILM[m.tenu]!.feuilles, tenu: m.tenu }; }
    const p = PAGES[plan], v = plan === "verifier" ? voeu.verdict : null;
    return { vue: p.vues[haute], heure: v === "modifie" ? MODIFIE : v === "intact" ? INTACT : plan === "routines" ? lumiere(voeu.jour) : p.heure, feuilles: v === "modifie" ? TEMPETE : v === "intact" ? RANGE : p.feuilles, tenu: -1 };
  }

  function avancer(dt: number) {
    const k = (v: number) => (calme ? 1 : 1 - Math.exp(-dt * v));
    temps += dt; relireEncre();
    if (voeu.plan !== plan) { plan = voeu.plan; depart = vuePosee; heureDepart = heurePosee; voyage = depart && !calme ? 0 : 1; }
    voyage = Math.min(1, voyage + dt / 1.7);
    const v = vouloir();
    // La caméra : un trajet entre deux pages, un ressort pendant le film.
    let vue = v.vue;
    if (voyage < 1 && depart) vue = entreVues(depart, v.vue, lisse(lisse(voyage)));
    else if (vuePosee) vue = entreVues(vuePosee, v.vue, k(5.5) || 0);
    if (voyage >= 1 && vuePosee) vue.oeil[1] -= Math.sin((k(5.5) || 0) * Math.PI) * Math.min(16, Math.hypot(vuePosee.oeil[0] - v.vue.oeil[0], vuePosee.oeil[2] - v.vue.oeil[2]) * 0.22);
    vuePosee = vue;
    heurePosee = heurePosee ? (voyage < 1 && heureDepart ? entreHeures(heureDepart, v.heure, lisse(voyage)) : entreHeures(heurePosee, v.heure, k(4))) : v.heure;
    // Les feuilles volantes changent d'occupation l'une après l'autre.
    if (v.feuilles !== f1 && mel >= 1) { f0 = f1; f1 = v.feuilles; mel = calme ? 1 : 0; }
    mel = Math.min(1, mel + dt / (v.feuilles === f1 ? 2 : 0.8));
    allure += ((v.feuilles === ARRET ? 0 : 1) - allure) * k(2.4); horloge += dt * allure;
    // La plume.
    if (trace < vise) trace = Math.min(vise, trace + dt * Math.max(26, (vise - trace) * 1.15));
    const enFilm = plan === "film";
    lignesEcrites += ((enFilm ? borne((voeu.film - 0.32) / 0.13) : plan === "atelier" ? 1 : v.feuilles === FILE ? 1 : 1) - lignesEcrites) * k(5);
    const poseTampon = (enFilm && v.tenu === 4) || voeu.verdict === "intact";
    leve += ((plan === "gains" || (enFilm && v.tenu === 5) ? 1 : poseTampon ? 0.36 : 0) - leve) * k(2.6);
    // Le tampon tombe d'un coup, laisse sa marque, puis se relève.
    if (poseTampon) { const avant = tampon_; tampon_ = Math.min(3, tampon_ + dt / 0.62); if (calme) tampon_ = 3; if (avant < 1 && tampon_ >= 1) { sceau = 1; onde = calme ? 0 : 0.001; secousse = calme ? 0 : 1; } } else { tampon_ = Math.max(0, Math.min(1, tampon_) === 1 ? 0 : tampon_ - dt); if (!(enFilm && v.tenu === 5)) sceau += (0 - sceau) * k(3); }
    if (enFilm && v.tenu === 5) sceau = 1;
    if (faites !== voeu.faites) { faites = voeu.faites; if (!calme) onde = 0.001; }
    if (coups !== voeu.coups) { coups = voeu.coups; if (!calme) trace = 0; }
    if (onde > 0) { onde += dt / 1.5; if (onde >= 1) onde = 0; }
    secousse *= 1 - k(5); tremble += dt * 60;
    const mal = voeu.verdict === "modifie" && plan === "verifier" ? 1 : 0;
    casse += (mal - casse) * k(mal ? 7 : 3); alerte += (mal - alerte) * k(4);
    for (let i = 0; i < 12; i++) tours[i]! += ((plan === "gains" ? voeu.gains?.[i] ?? 0 : 0) - tours[i]!) * k(4.6 - i * 0.16);
    voile += (1 - voile) * k(2.2);
    main = main.map((m, i) => m + ((calme ? 0 : souris[i]!) - m) * k(3));
  }

  function dessiner() {
    tailler();
    const v = vuePosee!, h = heurePosee!, p = pointe(), balance = calme ? 0 : 1;
    const anc = [p.x * v.pointe, 0, p.z * v.pointe], d = Math.hypot(...v.oeil.map((o, i) => o - v.cible[i]!));
    const az = main[0]! * -0.045 + Math.sin(temps * 0.21) * 0.008 * balance, el = main[1]! * 0.03 + Math.sin(temps * 0.17 + 2) * 0.006 * balance;
    const cible = v.cible.map((c, i) => c + anc[i]!), r = v.oeil.map((o, i) => o - v.cible[i]!);
    const rx = r[0]! * Math.cos(az) + r[2]! * Math.sin(az), rz = -r[0]! * Math.sin(az) + r[2]! * Math.cos(az), se = Math.sin(tremble) * secousse * 0.35;
    oeil = [cible[0]! + rx, Math.max(1.1, cible[1]! + r[1]! + el * d + se), cible[2]! + rz];
    const vp = fois(perspective(v.champ, L / H, 0.4, 1400, v.dx, v.dy), regarder(oeil, [cible[0]!, cible[1]! + se * 0.6, cible[2]!]));
    inv = inverser(vp);
    const nuit = borne((h.lampe[1] - h.soleil[1]) / 3 + 0.5), dirO = unite(VERS_SOLEIL.map((s, i) => s + (VERS_LAMPE[i]! - s) * lisse(nuit)));
    const c0 = plan === "gains" ? [0, 4, 0] : [p.x * 0.6, 5, p.z * 0.6], omb = fois(ortho(RAYON_OMBRE, 260), regarder(c0.map((c, i) => c + dirO[i]! * 130), c0));

    const commun = (q: Programme, m: M4) => q.utiliser().m("uVue", m).m("uOmbreM", omb).f("uOeil", ...oeil).f("uSoleil", ...h.soleil).f("uZenith", ...h.zenith).f("uHorizon", ...h.horizon).f("uAmbiance", ...h.ambiance).f("uLampe", ...h.lampe).f("uVersLampe", ...VERS_LAMPE)
      .f("uBrume", h.brume).f("uTemps", temps).f("uBande", plan === "film" ? -170 + 380 * borne((voeu.film - 0.09) / 0.2) : -999).f("uAlerte", alerte).i("uOmbre", 0).i("uLum", 1).i("uPano", 2).i("uFormulaire", 3).i("uTampon", 4);
    const lier = (u: number, t: WebGLTexture) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t); };
    const poseStylo = fois(poser(p.x + main[0]! * 0.2, 0.12 + p.haut + leve * 95 + (trace >= vise && !calme ? Math.sin(temps * 1.1) * 0.05 + 0.05 : 0), p.z), fois(tourner("z", Math.sin(temps * 9) * 0.006 * (trace < vise ? 1 : 0)), PENCHE));
    const chute = tampon_ < 1 ? 62 * (1 - tampon_ * tampon_ * tampon_) : tampon_ < 1.35 ? 0 : 11 * lisse(borne((tampon_ - 1.35) / 1.65)), SX = 23, SZ = 8;
    const poseTampon = fois(poser(SX, chute + 0.02, SZ), tourner("y", 0.4));
    const objets = (q: Programme) => {
      if (leve < 0.96) { q.m("uPose", poseStylo).f("uEch", stylo.ech).f("uPlume", 1).f("uCouleur", 0.006, 0.011, 0.055); gl.bindVertexArray(stylo.vao); gl.drawElements(gl.TRIANGLES, stylo.n, gl.UNSIGNED_INT, 0); }
      if (tampon_ > 0) { q.m("uPose", poseTampon).f("uEch", 1).f("uPlume", 0).f("uCouleur", 0.17, 0.008, 0.03); gl.bindVertexArray(cachet.vao); gl.drawElements(gl.TRIANGLES, cachet.n, gl.UNSIGNED_INT, 0); }
    };
    const volantes = (q: Programme) => { if (f0 === REPOS && f1 === REPOS) return; q.i("uF0", f0).i("uF1", f1).f("uMel", mel).f("uArret", horloge).f("uRemplies", lignesEcrites).f("uPile", plan === "gains" ? -200 : 24, -15); gl.bindVertexArray(feuille.vao); gl.drawElementsInstanced(gl.TRIANGLES, feuille.n, gl.UNSIGNED_SHORT, 0, FEUILLES); };
    const colonnes = (q: Programme) => { if (tours.every((t) => Math.abs(t) < 0.02)) return; q.liste("uTours[0]", tours); gl.bindVertexArray(cube.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, cube.n, 12); };

    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    lier(0, rien);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fOmbre); gl.viewport(0, 0, COTE_OMBRE, COTE_OMBRE); gl.clear(gl.DEPTH_BUFFER_BIT);
    objets(commun(pr.oObjet, omb)); volantes(commun(pr.oFeuille, omb)); colonnes(commun(pr.oTours, omb));

    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa!.f); gl.viewport(0, 0, L, H); gl.clear(gl.DEPTH_BUFFER_BIT);
    lier(0, tOmbre); lier(2, tPano); lier(3, tForm); lier(4, tCachet);
    objets(commun(pr.objet, vp)); volantes(commun(pr.feuille, vp)); colonnes(commun(pr.tours, vp));
    if (encre.n && trace > 0) { commun(pr.encre, vp).f("uTrace", trace).f("uCasse", casse); gl.bindVertexArray(encre.vao); gl.drawElements(gl.TRIANGLES, encre.n, gl.UNSIGNED_INT, 0); }
    lier(1, tVille); gl.enable(gl.CULL_FACE); commun(pr.ville, vp).f("uEch", ville.ech); gl.bindVertexArray(ville.vao); gl.drawElements(gl.TRIANGLES, ville.n, gl.UNSIGNED_INT, 0); gl.disable(gl.CULL_FACE);
    lier(1, tSol); commun(pr.sol, vp).f("uSceau", SX, SZ, 9.4, plan === "gains" ? 0 : sceau).f("uOnde", onde); gl.bindVertexArray(sol); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    commun(pr.ciel, vp).m("uInv", inv); gl.bindVertexArray(vide); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!calme) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); commun(pr.poussiere, vp).f("uTaille", H / Math.tan((v.champ * Math.PI) / 360)); gl.drawArrays(gl.POINTS, 0, 420); gl.disable(gl.BLEND); gl.depthMask(true); }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa!.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, cibles[0]!.f); gl.blitFramebuffer(0, 0, L, H, 0, 0, L, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);

    gl.disable(gl.DEPTH_TEST); gl.activeTexture(gl.TEXTURE0);
    const vers = (c: Cible | null, t: WebGLTexture) => { gl.bindFramebuffer(gl.FRAMEBUFFER, c?.f ?? null); gl.viewport(0, 0, c?.l ?? L, c?.h ?? H); gl.bindTexture(gl.TEXTURE_2D, t); };
    const net = v.flou > 0.02;
    for (let i = 2; i < 5; i++) { const s = i === 2 ? cibles[0]! : cibles[i - 1]!; vers(cibles[i]!, s.t); pr.flou.utiliser().i("uI", 0).f("uPas", 1 / s.l * (i === 2 ? 2 : 1), 1 / s.h * (i === 2 ? 2 : 1)).f("uSeuil", i === 2 ? 1.5 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (net) { vers(cibles[1]!, cibles[0]!.t); pr.champ.utiliser().i("uI", 0).f("uPas", H / 900 / L, H / 900 / H).f("uPoint", d).f("uOuverture", v.flou * 1.25); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    vers(null, cibles[0]!.t); lier(1, net ? cibles[1]!.t : rien); lier(2, cibles[2]!.t); lier(3, cibles[3]!.t); lier(4, cibles[4]!.t);
    pr.fin.utiliser().i("uI", 0).i("uC", 1).i("uB1", 2).i("uB2", 3).i("uB3", 4).f("uExpo", h.expo).f("uTemps", calme ? 0 : temps).f("uAsp", L / H).f("uVoile", voile); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  regard.viser = (x, y) => {
    const b = toile.getBoundingClientRect(), nx = ((x - b.left) / b.width) * 2 - 1, ny = 1 - ((y - b.top) / b.height) * 2;
    const q = [nx, ny, 1].concat(1), w = inv[3]! * q[0]! + inv[7]! * q[1]! + inv[11]! + inv[15]!;
    const loin = [0, 1, 2].map((l) => (inv[l]! * q[0]! + inv[4 + l]! * q[1]! + inv[8 + l]! + inv[12 + l]!) / w), dir = loin.map((c, i) => c - oeil[i]!);
    if (dir[1]! >= -1e-4) return null;
    const t = -oeil[1]! / dir[1]!;
    return auCadre(oeil[0]! + dir[0]! * t, oeil[2]! + dir[2]! * t);
  };

  let boucle = 0, dernier = 0, tic = 0, fini = false, somme = 0, comptes = 0, lents = 0, premier = true;
  const image_ = (t: number) => {
    if (fini) return;
    boucle = requestAnimationFrame(image_);
    if (calme && !voeu.neuf && !premier) return;
    const ecart = tic ? t - tic : 0; tic = t;
    // La définition s'ajuste seule à la machine ; rien ne disparaît de l'image.
    if (!calme && ecart && !premier) {
      // Des images de presque une seconde ou plus, coup sur coup : cette machine n'a pas de vraie carte graphique. On n'attend pas la moyenne, la page doit répondre.
      lents = ecart > 900 ? lents + 2 : ecart > 300 ? lents + 1 : 0;
      if (lents >= 4) { if (ecart > 900 || finesse <= 0.5) { calme = true; voeu.neuf = true; } finesse = 0.5; lents = somme = comptes = 0; }
      somme += ecart; comptes++;
      if (comptes === 24 || (somme > 1500 && comptes > 3)) {
        const m = somme / comptes;
        // Trop lent même au plus bas (pas de vraie carte graphique) : la ville ne bouge plus que quand on agit, la page reste fluide.
        if (m > 80 && finesse <= 0.5) calme = true;
        else if (m > 21 && finesse > 0.5) finesse = Math.max(0.5, finesse * (m > 34 ? 0.72 : 0.86));
        else if (m < 11 && finesse < 1) finesse = Math.min(1, finesse * 1.06);
        somme = comptes = 0;
      }
    }
    // Dans l'atelier la ville est un fond : une image sur deux, la page garde le reste de la machine.
    if (!calme && !premier && plan === "atelier" && voyage >= 1 && t - dernier < 28) return;
    const dt = Math.min(0.05, (t - dernier) / 1000 || 0.016);
    dernier = t; voeu.neuf = false;
    try { tailler(); avancer(dt); dessiner(); } catch (e) { fini = true; console.error(e); return; }
    if (premier) { premier = false; pret(); }
  };
  const bouge = (e: PointerEvent) => { if (e.pointerType === "mouse") souris = [(e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1]; };
  const cache = () => { cancelAnimationFrame(boucle); dernier = tic = lents = 0; if (!document.hidden && !fini) { voeu.neuf = true; boucle = requestAnimationFrame(image_); } };
  const redim = () => { voeu.neuf = true; };
  addEventListener("pointermove", bouge, { passive: true }); addEventListener("resize", redim); document.addEventListener("visibilitychange", cache);
  boucle = requestAnimationFrame(image_);
  return () => { fini = true; cancelAnimationFrame(boucle); regard.viser = null; removeEventListener("pointermove", bouge); removeEventListener("resize", redim); document.removeEventListener("visibilitychange", cache); };
}

/** Ce qui est imprimé autour de la case « Signature », dans la police du site. */
function formulaire(): HTMLCanvasElement {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, police = getComputedStyle(document.body).fontFamily;
  c.width = 2048; c.height = 1428;
  g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = g.fillStyle = "#fff";
  g.lineWidth = 9; g.strokeRect(44, 44, 1960, 1340);
  g.font = `600 74px ${police}`; g.fillText("Signature", 92, 150);
  g.font = `400 38px ${police}`; g.fillText("Lu et approuvé", 94, 206);
  g.textAlign = "right"; g.fillText("Fait à", 1500, 150); g.lineWidth = 4;
  g.beginPath(); g.moveTo(1520, 154); g.lineTo(1952, 154); g.moveTo(180, 1130); g.lineTo(1868, 1130); g.stroke();
  g.font = `400 32px ${police}`; g.fillText("Aucune ligne ne part sans ce paraphe", 1868, 1184);
  return c;
}
function rond(): HTMLCanvasElement {
  const c = document.createElement("canvas"), g = c.getContext("2d")!, police = getComputedStyle(document.body).fontFamily;
  c.width = c.height = 1024; g.fillStyle = "#000"; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = g.fillStyle = "#fff"; g.translate(512, 512);
  for (const [r, l] of [[486, 18], [318, 9]] as const) { g.lineWidth = l; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  g.textAlign = "center"; g.textBaseline = "middle"; g.font = `700 92px ${police}`;
  const mot = "Paraphe scellé Paraphe scellé ";
  [...mot].forEach((x, i) => { g.save(); g.rotate((i / mot.length) * Math.PI * 2); g.fillText(x, 0, -402); g.restore(); });
  g.font = `750 150px ${police}`; g.fillText("Bon pour", 0, -70); g.fillText("accord", 0, 82);
  return c;
}
export { TENUES };
