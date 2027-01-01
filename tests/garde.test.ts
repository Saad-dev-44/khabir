import { afterEach, describe, expect, it, vi } from "vitest";
import { refuser } from "@/lib/navigateur/garde";

const req = (h: Record<string, string> = {}) => new Request("http://localhost:3000/api/navigateur", { headers: { host: "localhost:3000", "sec-fetch-site": "same-origin", "x-forwarded-for": "::1", ...h } });
afterEach(() => vi.unstubAllEnvs());

describe("le navigateur ne répond qu'à cet ordinateur", () => {
  it("accepte la page de cet ordinateur", () => {
    for (const host of ["localhost:3000", "127.0.0.1:3000", "[::1]:3000", "localhost"]) expect(refuser(req({ host })), host).toBeNull();
  });
  it.each([
    ["un autre nom", { host: "attaquant.fr:3000" }], ["un nom qui ressemble", { host: "localhost.attaquant.fr" }], ["un relais", { "x-forwarded-host": "paraphe.fr" }],
    ["un autre ordinateur", { "x-forwarded-for": "192.168.1.20" }], ["un autre site", { "sec-fetch-site": "cross-site" }], ["un autre port", { "sec-fetch-site": "same-site" }], ["une adresse tapée", { "sec-fetch-site": "none" }],
  ])("refuse %s", (_, h) => expect(refuser(req(h as Record<string, string>))?.status).toBe(403));
  it("s'éteint sur un hébergement", () => {
    vi.stubEnv("VERCEL", "1"); expect(refuser(req())?.status).toBe(403);
    vi.unstubAllEnvs(); vi.stubEnv("PARAPHE_NAVIGATEUR", "non"); expect(refuser(req())?.status).toBe(403);
  });
});
