import { refuser } from "@/lib/navigateur/garde";
import { service } from "@/lib/navigateur/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** L'image du site et l'état, au fil de l'eau. */
export async function GET(req: Request) {
  const non = refuser(req);
  if (non) return non;
  const encodeur = new TextEncoder();
  let cesser = () => {};
  const corps = new ReadableStream<Uint8Array>({
    async start(c) {
      let fini = false;
      const fin = () => { if (fini) return; fini = true; clearInterval(pouls); quitter(); try { c.close(); } catch { /* déjà fermé */ } };
      const envoyer = (t: string) => { try { c.enqueue(encodeur.encode(t)); } catch { fin(); } };
      let quitter = () => {};
      // Une image en retard ne sert à rien : si la page ne suit pas, on la saute.
      const pouls = setInterval(() => envoyer(": la\n\n"), 15_000);
      cesser = fin;
      quitter = await service().abonner((type, d) => { if (type === "image" && (c.desiredSize ?? 0) < -6) return; envoyer(`event: ${type}\ndata: ${d}\n\n`); });
      if (fini) quitter();
      req.signal.addEventListener("abort", fin);
    },
    cancel: () => cesser(),
  });
  return new Response(corps, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}
