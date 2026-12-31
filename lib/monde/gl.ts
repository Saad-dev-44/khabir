/** Le strict nécessaire pour parler à la carte graphique : matrices, programmes, cibles. */
export type M4 = Float32Array;
type V = readonly number[];
export function fois(a: M4, b: M4): M4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) o[c * 4 + l] = a[l]! * b[c * 4]! + a[4 + l]! * b[c * 4 + 1]! + a[8 + l]! * b[c * 4 + 2]! + a[12 + l]! * b[c * 4 + 3]!;
  return o;
}
export function perspective(champ: number, asp: number, pres: number, loin: number, dx: number, dy: number): M4 {
  const f = 1 / Math.tan((champ * Math.PI) / 360), n = 1 / (pres - loin);
  return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, -dx * 2, -dy * 2, (loin + pres) * n, -1, 0, 0, 2 * loin * pres * n, 0]);
}
export const ortho = (r: number, loin: number): M4 => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / loin, 0, 0, 0, -1, 1]);
export function regarder(o: V, c: V, roulis = 0): M4 {
  const z = unite([o[0]! - c[0]!, o[1]! - c[1]!, o[2]! - c[2]!]), haut = [Math.sin(roulis), Math.cos(roulis), 0];
  const x = unite(croix(haut, z)), y = croix(z, x), d = (a: V) => -(a[0]! * o[0]! + a[1]! * o[1]! + a[2]! * o[2]!);
  return new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0, d(x), d(y), d(z), 1]);
}
export const croix = (a: V, b: V) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
export const unite = (a: V) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const poser = (x: number, y: number, z: number): M4 => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export function tourner(axe: "x" | "y" | "z", a: number): M4 {
  const c = Math.cos(a), s = Math.sin(a);
  return new Float32Array(axe === "x" ? [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1] : axe === "y" ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}
export function inverser(m: M4): M4 {
  const o = new Float32Array(16), a = Array.from({ length: 4 }, (_, l) => [...Array.from({ length: 4 }, (_, c) => m[c * 4 + l]!), ...Array.from({ length: 4 }, (_, c) => (c === l ? 1 : 0))]);
  for (let i = 0; i < 4; i++) {
    let p = i;
    for (let l = i + 1; l < 4; l++) if (Math.abs(a[l]![i]!) > Math.abs(a[p]![i]!)) p = l;
    [a[i], a[p]] = [a[p]!, a[i]!];
    const d = a[i]![i]!;
    a[i] = a[i]!.map((v) => v / d);
    for (let l = 0; l < 4; l++) if (l !== i) { const k = a[l]![i]!; a[l] = a[l]!.map((v, c) => v - k * a[i]![c]!); }
  }
  for (let l = 0; l < 4; l++) for (let c = 0; c < 4; c++) o[c * 4 + l] = a[l]![4 + c]!;
  return o;
}

export class Programme {
  readonly id: WebGLProgram;
  private lieux = new Map<string, WebGLUniformLocation | null>();
  private nuances: WebGLShader[];
  private verifie = false;
  /** La compilation part tout de suite ; on n'attend son résultat qu'au premier usage. */
  constructor(private gl: WebGL2RenderingContext, v: string, f: string) {
    this.id = gl.createProgram();
    this.nuances = ([[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as const).map(([t, s]) => { const n = gl.createShader(t)!; gl.shaderSource(n, s); gl.compileShader(n); gl.attachShader(this.id, n); return n; });
    gl.linkProgram(this.id);
  }
  pret(ext: { COMPLETION_STATUS_KHR: number } | null): boolean { return !ext || this.gl.getProgramParameter(this.id, ext.COMPLETION_STATUS_KHR) as boolean; }
  utiliser(): this {
    if (!this.verifie) {
      this.verifie = true;
      if (!this.gl.getProgramParameter(this.id, this.gl.LINK_STATUS)) throw new Error(this.nuances.map((n) => this.gl.getShaderInfoLog(n)).join("\n") || this.gl.getProgramInfoLog(this.id) || "programme refusé");
      this.nuances.forEach((n) => this.gl.deleteShader(n));
    }
    this.gl.useProgram(this.id);
    return this;
  }
  private lieu(n: string) { if (!this.lieux.has(n)) this.lieux.set(n, this.gl.getUniformLocation(this.id, n)); return this.lieux.get(n)!; }
  f(n: string, ...v: number[]): this {
    const l = this.lieu(n);
    if (l) { if (v.length === 1) this.gl.uniform1f(l, v[0]!); else if (v.length === 2) this.gl.uniform2f(l, v[0]!, v[1]!); else if (v.length === 3) this.gl.uniform3f(l, v[0]!, v[1]!, v[2]!); else this.gl.uniform4f(l, v[0]!, v[1]!, v[2]!, v[3]!); }
    return this;
  }
  i(n: string, v: number): this { const l = this.lieu(n); if (l) this.gl.uniform1i(l, v); return this; }
  m(n: string, v: M4): this { const l = this.lieu(n); if (l) this.gl.uniformMatrix4fv(l, false, v); return this; }
  liste(n: string, v: Float32Array): this { const l = this.lieu(n); if (l) this.gl.uniform1fv(l, v); return this; }
}
