/** Contrôles communs aux routes : même origine, taille limitée, JSON lisible. */
export const json = (corps: unknown, status = 200) => Response.json(corps, { status, headers: { "Cache-Control": "no-store" } });
export const adresse = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnue";

export async function lireCorps(req: Request, max: number): Promise<{ corps: unknown } | { refus: Response }> {
  const origine = req.headers.get("origin");
  const hote = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origine || !URL.canParse(origine) || new URL(origine).host !== hote) return { refus: json({ erreur: "Origine refusée." }, 403) };
  if (Number(req.headers.get("content-length") ?? 0) > max) return { refus: json({ erreur: "Message trop long." }, 413) };
  const brut = await req.text();
  if (brut.length > max) return { refus: json({ erreur: "Message trop long." }, 413) };
  try { return { corps: JSON.parse(brut) }; } catch { return { refus: json({ erreur: "Demande illisible." }, 400) }; }
}
