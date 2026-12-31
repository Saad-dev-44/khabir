import "@fontsource-variable/archivo/wdth.css";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Entete from "@/components/Entete";
import "./globals.css";
import "./styles/livre.css";
import "./styles/atelier.css";
import "./styles/pages.css";

export const metadata: Metadata = {
  title: "Paraphe : il fait le travail, vous signez",
  description: "Un assistant qui fait vos tâches répétitives dans le navigateur, étape par étape, et attend votre accord avant chaque envoi.",
};
export const viewport: Viewport = { themeColor: "#4a0d1d" };

export default function Racine({ children }: { children: ReactNode }) {
  return <html lang="fr"><body><a className="evitement" href="#contenu">Aller au contenu</a><Entete />{children}</body></html>;
}
