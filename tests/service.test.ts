import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Geste } from "@/lib/gestes/page";
import { creerArmoire } from "@/lib/navigateur/armoire";
import { composer } from "@/lib/navigateur/flow";

const vus: string[] = [];
let lent: Promise<void> | null = null;
vi.mock("@/lib/navigateur/chrome", () => ({ Pilote: class {
  url = "https://exemple.fr/"; nombre = 1; ouvert = true;
  async titre() { return ""; } async demarrer() {} async ecouter() {} voir() {}
  async ouvrir(u: string) { vus.push(u); await lent; }
  async faire(g: Geste) { vus.push(g.repere.libelle); return { libelle: g.repere.libelle, retrouve: null }; }
  async lire() { return null; } async lignes() { return []; }
} }));
const { Service } = await import("@/lib/navigateur/service");

const clic = (libelle: string): Geste => ({ type: "cliquer", repere: { genre: "bouton", libelle, id: "", nom: "", chemin: "", rang: 0, ligne: "" }, valeur: "", page: "" });
const preparer = async (libelle = "Menu", heure: string | null = null) => {
  const dossier = mkdtempSync(join(tmpdir(), "service-")), f = { ...composer({ nom: "Essai", depart: "https://exemple.fr/", gestes: [clic(libelle)], demandees: {}, preuve: "", seul: false }), heure };
  await creerArmoire(dossier).ranger(f);
  return { s: new Service(dossier), f };
};
const fini = (s: InstanceType<typeof Service>) => vi.waitFor(() => expect(s.etat().passage?.fini).toBe(true));
afterEach(() => { vus.length = 0; lent = null; vi.useRealTimers(); });

describe("lancer un flow", () => {
  it("un seul à la fois, même lancé deux fois d'affilée", async () => {
    const { s, f } = await preparer();
    const r = await Promise.allSettled([s.lancer(f.id), s.lancer(f.id)]);
    expect(r.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    await fini(s);
    expect(vus).toEqual(["https://exemple.fr/", "Menu"]);
    expect(s.etat().flows[0]!.dernier).toMatchObject({ faites: 1, reste: 0 });
  });
  it("arrêter pendant qu'il attend une signature ne clique pas", async () => {
    const { s, f } = await preparer("Envoyer");
    await s.lancer(f.id);
    await vi.waitFor(() => expect(s.etat().passage?.demande).toBeTruthy());
    vus.length = 0; s.arreter(); await fini(s);
    expect(vus).toEqual([]);
    expect(s.etat().passage!.message).toMatch(/Arrêté/);
  });
});

describe("l'heure quotidienne", () => {
  it("part à l'heure, une fois par jour, sans page ouverte", async () => {
    vi.useFakeTimers({ now: new Date(2027, 0, 4, 8, 0), toFake: ["Date", "setInterval", "clearInterval"] });
    const { s } = await preparer("Menu", "08:30");
    const avancer = async (minutes: number) => { for (let i = 0; i < minutes; i++) { vi.advanceTimersByTime(60_000); await new Promise((r) => setTimeout(r, 4)); } await new Promise((r) => setTimeout(r, 250)); };
    const passages = () => vus.filter((x) => x === "Menu").length;
    s.veiller();
    await new Promise((r) => setTimeout(r, 50));
    await avancer(25); expect(passages()).toBe(0);
    await avancer(10); expect(passages()).toBe(1);
    await avancer(60); expect(passages()).toBe(1);
    vi.setSystemTime(new Date(2027, 0, 5, 8, 31)); await avancer(2); expect(passages()).toBe(2);
  });
});
