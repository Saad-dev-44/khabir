import { expect, test } from "vitest";
import { repondreLocalement } from "@/lib/assistant-local";
import { DEBUTS } from "@/lib/debuts";

test("chaque exemple proposé dans l'atelier donne un plan", () => {
  for (const t of DEBUTS) expect(repondreLocalement(t, { recette: null, bilan: null }).recette, t).not.toBeNull();
});
