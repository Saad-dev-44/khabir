import "@fontsource-variable/bricolage-grotesque/opsz.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Entete from "@/components/Entete";
import Monde from "@/components/Monde";
import "./globals.css";
import "./styles/film.css";
import "./styles/atelier.css";
import "./styles/pages.css";
import "./styles/carnet.css";
import "./styles/routines.css";
import "./styles/navigateur.css";

const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const metadata: Metadata = {
  metadataBase: new URL(site ? `https://${site}` : "http://localhost:3000"),
  openGraph: { siteName: "Paraphe", locale: "fr_FR", type: "website" }, twitter: { card: "summary_large_image" },
  title: "Paraphe : il fait le travail, vous signez",
  description: "Montrez une tâche une seule fois : Paraphe la refait sur toutes les autres, chaque jour, dans les limites que vous avez signées.",
};
export const viewport: Viewport = { themeColor: "#0b1050" };

export default function Racine({ children }: { children: ReactNode }) {
  return <html lang="fr"><body><a className="evitement" href="#contenu">Aller au contenu</a><Monde /><Entete />{children}</body></html>;
}
