import "@fontsource-variable/bricolage-grotesque/opsz.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Entete from "@/components/Entete";
import Monde from "@/components/Monde";
import "./globals.css";
import "./styles/film.css";
import "./styles/atelier.css";
import "./styles/pages.css";

export const metadata: Metadata = {
  title: "Paraphe : il fait le travail, vous signez",
  description: "Un assistant qui fait vos tâches répétitives dans le navigateur, étape par étape, et attend votre accord avant chaque envoi.",
};
export const viewport: Viewport = { themeColor: "#0b1050" };

export default function Racine({ children }: { children: ReactNode }) {
  return <html lang="fr"><body><a className="evitement" href="#contenu">Aller au contenu</a><Monde /><Entete />{children}</body></html>;
}
