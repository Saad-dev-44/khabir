import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/sceau/route";
import { repondreLocalement } from "@/lib/assistant-local";
import { dateExcel } from "@/lib/excel";
import { type Constat, canonique, empreinte, sceller, verifier } from "@/lib/proces-verbal";
import { compter, noter } from "../evaluation/noter";
import { EXAMEN, REGLAGE } from "../evaluation/phrases";

const constat: Constat = { version: 1, titre: "Essai", conditions: [], debut: "2026-12-31T10:00:00.000Z", fin: "2026-12-31T10:01:00.000Z", paraphe: ["M0 0L1 1"],
  lignes: [{ nom: "Zoé", etat: "faite", detail: "fait", accord: { heure: "2026-12-31T10:00:30.000Z", lot: false }, contenu: [{ libelle: "Montant", valeur: "100 €" }] }] };
let envois: string[] = [];
const brancher = () => {
  envois = [];
  vi.stubGlobal("fetch", (_: string, o: { body: string }) => { envois.push(o.body); return POST(new Request("http://x.fr/api/sceau", { method: "POST", headers: { origin: "http://x.fr", host: "x.fr" }, body: o.body })); });
};
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("procès-verbal scellé", () => {
  it("reconnaît l'original, même si l'ordre du fichier a changé", async () => {
    vi.stubEnv("PARAPHE_SECRET", "s".repeat(40)); brancher();
    const sceau = await sceller(constat);
    expect(sceau).not.toBeNull();
    const inverse = Object.fromEntries(Object.entries(constat).reverse()) as unknown as Constat;
    expect(await verifier({ constat: inverse, sceau })).toBe("intact");
    expect(envois.join()).not.toMatch(/Zoé|100 €/);
  });
  it("voit un montant changé, une heure changée et un cachet inventé", async () => {
    vi.stubEnv("PARAPHE_SECRET", "s".repeat(40)); brancher();
    const sceau = (await sceller(constat))!;
    const autre = structuredClone(constat); autre.lignes[0]!.contenu[0]!.valeur = "900 €";
    expect(await verifier({ constat: autre, sceau })).toBe("modifie");
    expect(await verifier({ constat: autre, sceau: { ...sceau, empreinte: await empreinte(autre) } })).toBe("modifie");
    expect(await verifier({ constat, sceau: { ...sceau, heure: "2020-01-01T00:00:00.000Z" } })).toBe("modifie");
    vi.stubEnv("PARAPHE_SECRET", "t".repeat(40));
    expect(await verifier({ constat, sceau })).toBe("modifie");
  });
  it("sans secret, ne prétend rien", async () => {
    vi.stubEnv("PARAPHE_SECRET", ""); brancher();
    expect(await sceller(constat)).toBeNull();
    expect(await verifier({ constat, sceau: null })).toBe("sans_sceau");
    expect(await verifier({ constat, sceau: { empreinte: await empreinte(constat), heure: constat.fin, cachet: "a".repeat(64) } })).toBe("impossible");
  });
  it("écrit un même contenu d'une seule façon", () => expect(canonique({ b: [1, "é"], a: null })).toBe('{"a":null,"b":[1,"é"]}'));
});

it("dates Excel", () => {
  expect([dateExcel(46387), dateExcel(46387.5), dateExcel(0.375), dateExcel(44925, true)]).toEqual(["31/12/2026", "31/12/2026 12:00", "09:00", "31/12/2026"]);
});

it("examen de l'assistant : jamais de mauvais plan", () => {
  const passer = (l: typeof EXAMEN) => l.map((p) => noter(p, repondreLocalement(p.demande, { recette: null, bilan: null }).recette));
  expect(passer(REGLAGE).filter((x) => x.verdict !== "juste")).toEqual([]);
  expect(passer(EXAMEN).filter((x) => x.verdict === "faux")).toEqual([]);
  expect(compter(passer(EXAMEN)).justes).toBeGreaterThanOrEqual(27);
});
