import { describe, expect, it } from "vitest";
import { ruban } from "@/lib/monde/encre";
import { rentrer, type Trait } from "@/lib/trace";
import { FILM, TENUES, entreVues, moment } from "@/lib/monde/plans";

describe("le film", () => {
  it("tient chaque acte immobile et n'oublie aucun point du défilement", () => {
    TENUES.forEach(([d, f], i) => expect(moment((d + f) / 2)).toEqual({ a: i, b: i, f: 0, tenu: i }));
    let avant = -1;
    for (let p = 0; p <= 1; p += 0.001) { const m = moment(p), x = m.a + m.f; expect(x).toBeGreaterThanOrEqual(avant - 1e-9); expect(m.b - m.a).toBeLessThanOrEqual(1); avant = x; }
    expect(TENUES).toHaveLength(FILM.length);
  });
  it("arrive exactement sur la vue demandée", () => {
    const [a, b] = [FILM[0]!.vues[0], FILM[1]!.vues[0]];
    entreVues(a, b, 1).oeil.forEach((v, i) => expect(v).toBeCloseTo(b.oeil[i]!, 6));
    expect(entreVues(a, b, 0.5).oeil[1]).toBeGreaterThan((a.oeil[1] + b.oeil[1]) / 2);
  });
});
describe("l'encre", () => {
  it("ne casse sur aucun tracé : vide, un point, des points confondus", () => {
    for (const t of [[], [[]], [[[10, 10]]], [[[10, 10], [10, 10], [10, 10]]], [[[10, 10], [60, 40], [90, 20]]]] as [number, number][][][]) {
      const r = ruban(t);
      expect([...r.sommets].every(Number.isFinite)).toBe(true);
      expect(Number.isFinite(r.pointe(1e9).x + r.pointe(0).z)).toBe(true);
    }
  });
});
describe("une signature plus grande que le cadre", () => {
  it("est réduite sans être coupée ni déformée", () => {
    const grand: Trait[] = [[[-40, -50], [100, 60]], [[330, 190], [150, 20]]];
    const r = rentrer(grand), p = r.flat();
    expect(p.every(([x, y]) => x >= 5.99 && x <= 294.01 && y >= 5.99 && y <= 114.01)).toBe(true);
    const pente = (t: Trait) => (t[1]![1] - t[0]![1]) / (t[1]![0] - t[0]![0]);
    expect(pente(r[0]!)).toBeCloseTo(pente(grand[0]!), 6);
    expect(rentrer([[[20, 20], [80, 60]]])).toEqual([[[20, 20], [80, 60]]]);
    expect(rentrer([])).toEqual([]);
  });
});
